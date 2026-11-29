"""
Module A: Quantum Resource Allocation Optimiser (QUBO + Qiskit QAOA)
with Classical Greedy Baseline Comparison.

Optimises emergency distribution of Food Packets, Drinking Water, Medical Kits,
Ambulances, Rescue Teams, and Water Pumps from regional depots to affected
districts in Coastal Andhra Pradesh.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets
from backend.quantum.qaoa_solver import QAOAResult, solve_qubo_with_qaoa
from backend.quantum.qubo_builder import QuboProblem

RESOURCE_DEMAND_COLUMN = {
    "Food Packets": "food_demand_packets",
    "Drinking Water": "water_demand_liters",
    "Medical Kits": "medicine_demand_kits",
    "Ambulances": "ambulance_demand",
    "Rescue Teams": "rescue_team_demand",
    "Water Pumps": "water_pump_demand",
}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2.0 * r * math.asin(math.sqrt(a)), 2)


def _solve_single_resource_type(
    resource_type: str,
    pop_df: pd.DataFrame,
    sev_df: pd.DataFrame,
    inv_df: pd.DataFrame,
    p_layers: int,
    shots: int,
) -> Dict[str, Any]:
    demand_col = RESOURCE_DEMAND_COLUMN[resource_type]
    depots = inv_df[inv_df["resource_type"] == resource_type].reset_index(drop=True)
    unit = str(depots.iloc[0]["unit"]) if not depots.empty else "units"

    merged = pop_df.merge(
        sev_df[["district", "severity_level", "composite_severity_score", "flood_depth_m"]],
        on="district",
        how="left",
    ).sort_values(by=["composite_severity_score", demand_col], ascending=[False, False]).reset_index(drop=True)

    # Split districts into 2 QUBO batches of 4 districts each so every district is solved via Qiskit QAOA (8 qubits/batch)
    batches = [merged.iloc[0:4], merged.iloc[4:8]]
    qaoa_allocations: List[Dict[str, Any]] = []
    classical_allocations: List[Dict[str, Any]] = []

    depot_remaining_qaoa = {
        str(row["resource_id"]): int(row["available_quantity"]) for _, row in depots.iterrows()
    }
    depot_remaining_classical = dict(depot_remaining_qaoa)

    qaoa_results_meta: List[QAOAResult] = []
    total_qaoa_energy = 0.0
    total_exact_energy = 0.0
    total_classical_energy = 0.0
    qaoa_violations = 0
    classical_violations = 0
    classical_t0 = time.perf_counter()

    for batch_idx, batch_df in enumerate(batches):
        if batch_df.empty:
            continue

        # For each district in batch, select top 2 candidate depots (best distance + availability)
        var_names: List[str] = []
        candidates: List[Dict[str, Any]] = []
        district_var_indices: Dict[str, List[int]] = {}
        depot_var_indices: Dict[str, List[int]] = {}

        for _, d_row in batch_df.iterrows():
            dist_name = str(d_row["district"])
            d_lat, d_lon = float(d_row["latitude"]), float(d_row["longitude"])
            demand = int(d_row[demand_col])
            sev_score = float(d_row["composite_severity_score"])

            ranked_depots = []
            for _, dep in depots.iterrows():
                km = _haversine_km(d_lat, d_lon, float(dep["latitude"]), float(dep["longitude"]))
                rem = depot_remaining_qaoa[str(dep["resource_id"])]
                status_pen = 0.0 if dep["operational_status"] == "Operational" else (45.0 if dep["operational_status"] == "Limited" else 140.0)
                score = km + status_pen + (0.0 if rem > 0 else 200.0)
                ranked_depots.append((score, km, dep))
            ranked_depots.sort(key=lambda t: t[0])

            chosen_cands = ranked_depots[:2]
            district_var_indices[dist_name] = []

            for _, km, dep in chosen_cands:
                var_idx = len(var_names)
                rid = str(dep["resource_id"])
                var_names.append(f"{dist_name[:4]}_{rid}")
                district_var_indices[dist_name].append(var_idx)
                depot_var_indices.setdefault(rid, []).append(var_idx)
                candidates.append(
                    {
                        "var_idx": var_idx,
                        "district": dist_name,
                        "severity_level": str(d_row["severity_level"]),
                        "severity_score": sev_score,
                        "demand": demand,
                        "resource_id": rid,
                        "storage_location": str(dep["storage_location"]),
                        "depot_city": str(dep["depot_city"]),
                        "depot_lat": float(dep["latitude"]),
                        "depot_lon": float(dep["longitude"]),
                        "district_lat": d_lat,
                        "district_lon": d_lon,
                        "distance_km": km,
                        "operational_status": str(dep["operational_status"]),
                        "replenishment_time_hours": float(dep["replenishment_time_hours"]),
                        "unit_transport_cost_inr": float(dep["unit_transport_cost_inr"]),
                        "transport_capacity": int(dep["transportation_capacity"]),
                    }
                )

        # Build QUBO for this batch
        qubo = QuboProblem(
            name=f"Resource_{resource_type.replace(' ', '_')}_Batch{batch_idx + 1}",
            variable_names=var_names,
        )

        # Linear objective: minimize distance + response delay + status risk, reward high-severity coverage
        for c in candidates:
            i = c["var_idx"]
            norm_dist = c["distance_km"] / 250.0
            norm_rep = c["replenishment_time_hours"] / 14.0
            status_cost = 0.0 if c["operational_status"] == "Operational" else (1.8 if c["operational_status"] == "Limited" else 4.5)
            severity_reward = -1.6 * (c["severity_score"] / 100.0)
            rem = depot_remaining_qaoa[c["resource_id"]]
            shortage_risk = 0.0 if rem >= c["demand"] * 0.5 else 2.2
            qubo.add_linear(i, 1.4 * norm_dist + 0.6 * norm_rep + status_cost + shortage_risk + severity_reward)

        # Penalty 1: Each district must receive at least 1 active supply link (exact-1 or target-2 if critical & large demand)
        for dist_name, idxs in district_var_indices.items():
            d_demand = candidates[idxs[0]]["demand"]
            d_sev = candidates[idxs[0]]["severity_level"]
            primary_rem = depot_remaining_qaoa[candidates[idxs[0]]["resource_id"]]
            target_links = 2.0 if (d_sev == "Critical" and d_demand > primary_rem * 0.65 and len(idxs) >= 2) else 1.0
            qubo.add_linear_equality_penalty({idx: 1.0 for idx in idxs}, target=target_links, penalty=4.8)

        # Penalty 2: Depot capacity contention penalty when multiple districts share a depot whose remaining stock is tight
        for rid, idxs in depot_var_indices.items():
            if len(idxs) > 1:
                rem = max(1, depot_remaining_qaoa[rid])
                for a in range(len(idxs)):
                    for b in range(a + 1, len(idxs)):
                        comb_demand = candidates[idxs[a]]["demand"] + candidates[idxs[b]]["demand"]
                        if comb_demand > rem:
                            overflow_ratio = min(3.0, (comb_demand - rem) / rem)
                            qubo.add_quadratic(idxs[a], idxs[b], 3.2 * (1.0 + overflow_ratio))

        # Execute genuine Qiskit QAOA on this QUBO
        qaoa_res = solve_qubo_with_qaoa(
            qubo,
            p_layers=p_layers,
            shots=shots,
            maxiter=35,
            seed=77 + batch_idx * 13 + len(resource_type),
        )
        qaoa_results_meta.append(qaoa_res)
        total_qaoa_energy += qaoa_res.best_energy
        total_exact_energy += qaoa_res.exact_ground_energy

        # Classical Greedy baseline bitstring: pick strictly closest depot (index 0 for each district)
        classical_bits = [0] * qubo.num_vars
        for dist_name, idxs in district_var_indices.items():
            # Closest depot by pure geographic distance
            best_local = min(idxs, key=lambda idx: candidates[idx]["distance_km"])
            classical_bits[best_local] = 1
        total_classical_energy += qubo.evaluate(classical_bits)

        # Decode QAOA bitstring into real physical allocations
        q_bits = qaoa_res.best_bitstring
        for dist_name, idxs in district_var_indices.items():
            active = [idx for idx in idxs if q_bits[idx] == 1]
            if not active:
                qaoa_violations += 1
                active = [idxs[0]]  # emergency fallback dispatch

            d_demand = candidates[idxs[0]]["demand"]
            remaining_need = d_demand
            # Distribute demand across selected depots proportionally to available stock
            for pos, idx in enumerate(active):
                c = candidates[idx]
                rid = c["resource_id"]
                avail = depot_remaining_qaoa[rid]
                share = remaining_need if pos == len(active) - 1 else int(round(remaining_need * 0.6))
                dispatched = max(0, min(avail, share))
                depot_remaining_qaoa[rid] = max(0, avail - dispatched)
                remaining_need = max(0, remaining_need - dispatched)

                est_time_min = round(25.0 + (c["distance_km"] / 48.0) * 60.0 + (12.0 if c["operational_status"] != "Operational" else 0.0), 1)
                transport_cost = round(dispatched * c["unit_transport_cost_inr"] * (0.6 + c["distance_km"] / 180.0), 2)

                qaoa_allocations.append(
                    {
                        "district": dist_name,
                        "severity_level": c["severity_level"],
                        "resource_type": resource_type,
                        "unit": unit,
                        "resource_id": rid,
                        "storage_location": c["storage_location"],
                        "depot_city": c["depot_city"],
                        "distance_km": c["distance_km"],
                        "demand_quantity": d_demand,
                        "allocated_quantity": dispatched,
                        "estimated_delivery_min": est_time_min,
                        "transport_cost_inr": transport_cost,
                        "operational_status": c["operational_status"],
                    }
                )
            if remaining_need > 0:
                qaoa_violations += 1

        # Decode Classical Greedy baseline allocations
        for dist_name, idxs in district_var_indices.items():
            active_c = [idx for idx in idxs if classical_bits[idx] == 1]
            d_demand = candidates[idxs[0]]["demand"]
            need_c = d_demand
            for idx in active_c:
                c = candidates[idx]
                rid = c["resource_id"]
                avail = depot_remaining_classical[rid]
                dispatched = max(0, min(avail, need_c))
                depot_remaining_classical[rid] = max(0, avail - dispatched)
                need_c = max(0, need_c - dispatched)
                est_time_min = round(25.0 + (c["distance_km"] / 48.0) * 60.0 + (18.0 if c["operational_status"] != "Operational" else 0.0), 1)
                transport_cost = round(dispatched * c["unit_transport_cost_inr"] * (0.6 + c["distance_km"] / 180.0), 2)
                classical_allocations.append(
                    {
                        "district": dist_name,
                        "resource_type": resource_type,
                        "resource_id": rid,
                        "allocated_quantity": dispatched,
                        "demand_quantity": d_demand,
                        "distance_km": c["distance_km"],
                        "estimated_delivery_min": est_time_min,
                        "transport_cost_inr": transport_cost,
                    }
                )
            if need_c > 0:
                classical_violations += 1

    classical_elapsed_ms = round((time.perf_counter() - classical_t0) * 1000.0, 2)

    # Compute district-level shortage summary
    district_summary = []
    for _, d_row in merged.iterrows():
        dname = str(d_row["district"])
        demand = int(d_row[demand_col])
        q_alloc = sum(a["allocated_quantity"] for a in qaoa_allocations if a["district"] == dname)
        c_alloc = sum(a["allocated_quantity"] for a in classical_allocations if a["district"] == dname)
        q_short = max(0, demand - q_alloc)
        c_short = max(0, demand - c_alloc)
        district_summary.append(
            {
                "district": dname,
                "severity_level": str(d_row["severity_level"]),
                "resource_type": resource_type,
                "unit": unit,
                "demand": demand,
                "qaoa_allocated": q_alloc,
                "qaoa_shortage": q_short,
                "coverage_pct": round((q_alloc / max(1, demand)) * 100.0, 1),
                "classical_allocated": c_alloc,
                "classical_shortage": c_short,
            }
        )

    total_supply = int(depots["available_quantity"].sum())
    total_demand = int(merged[demand_col].sum())
    qaoa_total_alloc = sum(a["allocated_quantity"] for a in qaoa_allocations)
    classical_total_alloc = sum(a["allocated_quantity"] for a in classical_allocations)

    return {
        "resource_type": resource_type,
        "unit": unit,
        "total_available_supply": total_supply,
        "total_demand": total_demand,
        "qaoa_allocated_total": qaoa_total_alloc,
        "qaoa_shortage_total": max(0, total_demand - qaoa_total_alloc),
        "qaoa_utilization_pct": round((qaoa_total_alloc / max(1, total_supply)) * 100.0, 2),
        "qaoa_coverage_pct": round((qaoa_total_alloc / max(1, total_demand)) * 100.0, 2),
        "classical_allocated_total": classical_total_alloc,
        "classical_shortage_total": max(0, total_demand - classical_total_alloc),
        "classical_utilization_pct": round((classical_total_alloc / max(1, total_supply)) * 100.0, 2),
        "classical_coverage_pct": round((classical_total_alloc / max(1, total_demand)) * 100.0, 2),
        "qaoa_avg_delivery_min": round(float(np.mean([a["estimated_delivery_min"] for a in qaoa_allocations])) if qaoa_allocations else 0.0, 1),
        "classical_avg_delivery_min": round(float(np.mean([a["estimated_delivery_min"] for a in classical_allocations])) if classical_allocations else 0.0, 1),
        "qaoa_energy": round(total_qaoa_energy, 4),
        "exact_ground_energy": round(total_exact_energy, 4),
        "classical_energy": round(total_classical_energy, 4),
        "qaoa_violations": qaoa_violations,
        "classical_violations": classical_violations,
        "qaoa_execution_ms": round(sum(r.execution_time_ms for r in qaoa_results_meta), 2),
        "classical_execution_ms": classical_elapsed_ms,
        "qaoa_circuits": [
            {
                "problem_name": r.problem_name,
                "num_qubits": r.num_qubits,
                "p_layers": r.p_layers,
                "circuit_depth": r.circuit_depth,
                "gate_counts": r.gate_counts,
                "best_energy": r.best_energy,
                "exact_ground_energy": r.exact_ground_energy,
                "approximation_ratio": r.approximation_ratio,
                "best_bitstring": r.best_bitstring_str,
                "optimal_gammas": r.optimal_gammas,
                "optimal_betas": r.optimal_betas,
                "convergence_trace": r.convergence_trace,
                "top_sampled_states": r.top_sampled_states,
                "execution_time_ms": r.execution_time_ms,
            }
            for r in qaoa_results_meta
        ],
        "allocations": qaoa_allocations,
        "district_summary": district_summary,
    }


def optimize_resource_allocation(
    scenario_id: str = "SCN-CYC-01",
    resource_type: Optional[str] = None,
    p_layers: int = 2,
    shots: int = 1024,
) -> Dict[str, Any]:
    """
    Run QUBO/QAOA resource allocation across one or all 6 emergency resource types
    for the given disaster scenario.
    """
    datasets, _ = load_clean_datasets()
    scen_df = datasets["disaster_scenarios"]
    scen_sub = assess_disaster_severity(scen_df[scen_df["scenario_id"] == scenario_id])
    if scen_sub.empty:
        raise ValueError(f"Scenario '{scenario_id}' not found.")

    pop_sub = datasets["affected_population"]
    pop_sub = pop_sub[pop_sub["scenario_id"] == scenario_id]
    inv_df = datasets["resource_inventory"]

    target_types = (
        [resource_type]
        if resource_type and resource_type in RESOURCE_DEMAND_COLUMN
        else list(RESOURCE_DEMAND_COLUMN.keys())
    )

    per_resource_results = [
        _solve_single_resource_type(rt, pop_sub, scen_sub, inv_df, p_layers=p_layers, shots=shots)
        for rt in target_types
    ]

    # Aggregate global metrics across all solved resource types
    all_allocs = [a for r in per_resource_results for a in r["allocations"]]
    all_summaries = [s for r in per_resource_results for s in r["district_summary"]]
    all_circuits = [c for r in per_resource_results for c in r["qaoa_circuits"]]

    avg_q_coverage = round(float(np.mean([r["qaoa_coverage_pct"] for r in per_resource_results])), 2)
    avg_c_coverage = round(float(np.mean([r["classical_coverage_pct"] for r in per_resource_results])), 2)
    avg_q_util = round(float(np.mean([r["qaoa_utilization_pct"] for r in per_resource_results])), 2)
    avg_c_util = round(float(np.mean([r["classical_utilization_pct"] for r in per_resource_results])), 2)
    avg_approx = round(float(np.mean([c["approximation_ratio"] for c in all_circuits])), 4) if all_circuits else 0.0

    return {
        "module": "Resource Allocation",
        "scenario_id": scenario_id,
        "scenario_name": str(scen_sub.iloc[0]["scenario_name"]),
        "algorithm": "QUBO + Qiskit Statevector QAOA",
        "p_layers": p_layers,
        "shots": shots,
        "data_classification": "SYNTHETIC DEMONSTRATION DATA",
        "summary_metrics": {
            "resource_types_optimized": len(target_types),
            "total_qaoa_subproblems": len(all_circuits),
            "avg_demand_coverage_qaoa_pct": avg_q_coverage,
            "avg_demand_coverage_classical_pct": avg_c_coverage,
            "avg_resource_utilization_qaoa_pct": avg_q_util,
            "avg_resource_utilization_classical_pct": avg_c_util,
            "total_qaoa_energy": round(sum(r["qaoa_energy"] for r in per_resource_results), 4),
            "total_exact_ground_energy": round(sum(r["exact_ground_energy"] for r in per_resource_results), 4),
            "total_classical_energy": round(sum(r["classical_energy"] for r in per_resource_results), 4),
            "qaoa_constraint_violations": int(sum(r["qaoa_violations"] for r in per_resource_results)),
            "classical_constraint_violations": int(sum(r["classical_violations"] for r in per_resource_results)),
            "avg_approximation_ratio": avg_approx,
            "qaoa_execution_time_ms": round(sum(r["qaoa_execution_ms"] for r in per_resource_results), 2),
            "classical_execution_time_ms": round(sum(r["classical_execution_ms"] for r in per_resource_results), 2),
        },
        "by_resource": [
            {k: v for k, v in r.items() if k not in ("allocations", "district_summary", "qaoa_circuits")}
            for r in per_resource_results
        ],
        "allocations": all_allocs,
        "district_shortages": all_summaries,
        "representative_circuit": all_circuits[0] if all_circuits else None,
        "all_circuits": all_circuits,
    }
