"""
Module B: Quantum Shelter Allocation Optimiser (QUBO + Qiskit QAOA)
with Classical Nearest-Shelter Baseline Comparison.

Assigns affected coastal population zones to emergency cyclone shelters while
balancing shelter capacity, travel distance, safety rating, and accessibility,
using quadratic penalty terms to prevent shelter overcrowding and unsafe assignments.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List

import numpy as np
import pandas as pd

from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets
from backend.quantum.qaoa_solver import QAOAResult, solve_qubo_with_qaoa
from backend.quantum.qubo_builder import QuboProblem


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2.0 * r * math.asin(math.sqrt(a)), 2)


def optimize_shelter_allocation(
    scenario_id: str = "SCN-CYC-01",
    p_layers: int = 2,
    shots: int = 1024,
) -> Dict[str, Any]:
    """
    Formulate and solve the Shelter Allocation QUBO via Qiskit QAOA across
    all 8 coastal districts (two 4-zone x 3-shelter = 12-qubit QUBO blocks).
    """
    datasets, _ = load_clean_datasets()
    scen_df = assess_disaster_severity(
        datasets["disaster_scenarios"][datasets["disaster_scenarios"]["scenario_id"] == scenario_id]
    )
    if scen_df.empty:
        raise ValueError(f"Scenario '{scenario_id}' not found.")

    pop_df = datasets["affected_population"]
    pop_df = pop_df[pop_df["scenario_id"] == scenario_id].merge(
        scen_df[["district", "severity_level", "composite_severity_score", "flood_depth_m"]],
        on="district",
        how="left",
    ).sort_values(by="composite_severity_score", ascending=False).reset_index(drop=True)

    shelters_df = datasets["shelter_capacity"].copy()
    shelter_lookup = {str(r["shelter_id"]): r.to_dict() for _, r in shelters_df.iterrows()}

    # Track dynamic occupancy during assignment
    qaoa_occ = {sid: int(info["occupied_capacity"]) for sid, info in shelter_lookup.items()}
    classical_occ = dict(qaoa_occ)

    # Two spatial/priority QUBO blocks of 4 zones x 3 candidate shelters = 12 qubits each
    blocks = [pop_df.iloc[0:4], pop_df.iloc[4:8]]
    qaoa_assignments: List[Dict[str, Any]] = []
    classical_assignments: List[Dict[str, Any]] = []
    circuits_meta: List[Dict[str, Any]] = []

    total_qaoa_energy = 0.0
    total_exact_energy = 0.0
    total_classical_energy = 0.0
    qaoa_violations = 0
    classical_violations = 0
    classical_t0 = time.perf_counter()

    for b_idx, block_df in enumerate(blocks):
        if block_df.empty:
            continue

        var_names: List[str] = []
        candidates: List[Dict[str, Any]] = []
        zone_vars: Dict[str, List[int]] = {}
        shelter_vars: Dict[str, List[int]] = {}

        for _, z_row in block_df.iterrows():
            zid = str(z_row["zone_id"])
            district = str(z_row["district"])
            z_lat, z_lon = float(z_row["latitude"]), float(z_row["longitude"])
            # Evacuation target = vulnerable population + flood-driven emergency evacuees
            evac_need = int(round(int(z_row["vulnerable_population"]) * 0.78))

            # Select 3 candidate shelters (prioritizing same district + nearest high-capacity inland shelter)
            scored_shelters = []
            for sid, s_info in shelter_lookup.items():
                km = _haversine_km(z_lat, z_lon, float(s_info["latitude"]), float(s_info["longitude"]))
                same_dist_bonus = -15.0 if s_info["district"] == district else 0.0
                scored_shelters.append((km + same_dist_bonus, km, sid, s_info))
            scored_shelters.sort(key=lambda t: t[0])

            top3 = scored_shelters[:3]
            zone_vars[zid] = []

            for _, km, sid, s_info in top3:
                v_idx = len(var_names)
                var_names.append(f"{zid}_{sid}")
                zone_vars[zid].append(v_idx)
                shelter_vars.setdefault(sid, []).append(v_idx)
                avail = max(0, int(s_info["total_capacity"]) - qaoa_occ[sid])
                candidates.append(
                    {
                        "var_idx": v_idx,
                        "zone_id": zid,
                        "zone_name": str(z_row["zone_name"]),
                        "district": district,
                        "severity_level": str(z_row["severity_level"]),
                        "evacuees_needed": evac_need,
                        "shelter_id": sid,
                        "shelter_name": str(s_info["shelter_name"]),
                        "shelter_district": str(s_info["district"]),
                        "distance_km": km,
                        "safety_rating": float(s_info["safety_rating"]),
                        "accessibility_status": str(s_info["accessibility_status"]),
                        "total_capacity": int(s_info["total_capacity"]),
                        "available_capacity_snapshot": avail,
                    }
                )

        qubo = QuboProblem(
            name=f"Shelter_Allocation_Block{b_idx + 1}",
            variable_names=var_names,
        )

        # Objective: minimize distance + accessibility hazard + capacity shortfall, maximize safety rating
        for c in candidates:
            i = c["var_idx"]
            norm_dist = c["distance_km"] / 90.0
            safety_term = -0.35 * (c["safety_rating"] - 6.0)
            access_pen = (
                0.0
                if c["accessibility_status"] == "Operational"
                else (2.6 if c["accessibility_status"] == "Restricted" else 6.5)
            )
            overflow = max(0, c["evacuees_needed"] - c["available_capacity_snapshot"])
            cap_pen = 4.2 * (overflow / max(1.0, c["evacuees_needed"])) if overflow > 0 else 0.0
            qubo.add_linear(i, 1.35 * norm_dist + safety_term + access_pen + cap_pen)

        # Constraint 1: Exactly one shelter assigned per affected zone
        for zid, idxs in zone_vars.items():
            qubo.add_exact_one_penalty(idxs, penalty=7.5)

        # Constraint 2: Quadratic overcrowding penalty if two zones share the same shelter exceeding capacity
        for sid, idxs in shelter_vars.items():
            if len(idxs) > 1:
                avail = max(1, int(shelter_lookup[sid]["total_capacity"]) - qaoa_occ[sid])
                for a in range(len(idxs)):
                    for b in range(a + 1, len(idxs)):
                        comb = candidates[idxs[a]]["evacuees_needed"] + candidates[idxs[b]]["evacuees_needed"]
                        if comb > avail:
                            qubo.add_quadratic(idxs[a], idxs[b], 5.5 * (comb / avail))

        def _is_exact_one_feasible(bits: List[int]) -> bool:
            return all(sum(bits[idx] for idx in idxs) == 1 for idxs in zone_vars.values())

        qaoa_res: QAOAResult = solve_qubo_with_qaoa(
            qubo,
            p_layers=p_layers,
            shots=shots,
            maxiter=35,
            seed=107 + b_idx * 17,
            feasibility_filter=_is_exact_one_feasible,
        )
        total_qaoa_energy += qaoa_res.best_energy
        total_exact_energy += qaoa_res.exact_ground_energy

        # Classical baseline: naive nearest shelter by raw distance (ignoring safety/access/shared capacity)
        c_bits = [0] * qubo.num_vars
        for zid, idxs in zone_vars.items():
            nearest = min(idxs, key=lambda idx: candidates[idx]["distance_km"])
            c_bits[nearest] = 1
        total_classical_energy += qubo.evaluate(c_bits)

        circuits_meta.append(
            {
                "problem_name": qaoa_res.problem_name,
                "num_qubits": qaoa_res.num_qubits,
                "p_layers": qaoa_res.p_layers,
                "circuit_depth": qaoa_res.circuit_depth,
                "gate_counts": qaoa_res.gate_counts,
                "best_energy": qaoa_res.best_energy,
                "exact_ground_energy": qaoa_res.exact_ground_energy,
                "approximation_ratio": qaoa_res.approximation_ratio,
                "best_bitstring": qaoa_res.best_bitstring_str,
                "optimal_gammas": qaoa_res.optimal_gammas,
                "optimal_betas": qaoa_res.optimal_betas,
                "convergence_trace": qaoa_res.convergence_trace,
                "top_sampled_states": qaoa_res.top_sampled_states,
                "execution_time_ms": qaoa_res.execution_time_ms,
            }
        )

        # Decode QAOA assignments
        q_bits = qaoa_res.best_bitstring
        for zid, idxs in zone_vars.items():
            chosen = [idx for idx in idxs if q_bits[idx] == 1]
            if len(chosen) != 1:
                qaoa_violations += 1
                chosen = [min(idxs, key=lambda idx: candidates[idx]["distance_km"])]
            c = candidates[chosen[0]]
            sid = c["shelter_id"]
            evac = c["evacuees_needed"]
            tot_cap = int(shelter_lookup[sid]["total_capacity"])
            avail_before = max(0, tot_cap - qaoa_occ[sid])
            assigned = min(evac, avail_before)
            overflow = max(0, evac - avail_before)
            qaoa_occ[sid] = qaoa_occ[sid] + evac
            if overflow > 0 or c["accessibility_status"] != "Operational":
                qaoa_violations += 1

            qaoa_assignments.append(
                {
                    "zone_id": zid,
                    "zone_name": c["zone_name"],
                    "district": c["district"],
                    "severity_level": c["severity_level"],
                    "evacuees_needed": evac,
                    "assigned_shelter_id": sid,
                    "assigned_shelter_name": c["shelter_name"],
                    "shelter_district": c["shelter_district"],
                    "distance_km": c["distance_km"],
                    "safety_rating": c["safety_rating"],
                    "accessibility_status": c["accessibility_status"],
                    "capacity_before": avail_before,
                    "assigned_within_capacity": assigned,
                    "overflow_population": overflow,
                    "overcrowding_warning": overflow > 0,
                }
            )

        # Decode Classical baseline assignments
        for zid, idxs in zone_vars.items():
            chosen_c = [idx for idx in idxs if c_bits[idx] == 1][0]
            c = candidates[chosen_c]
            sid = c["shelter_id"]
            evac = c["evacuees_needed"]
            tot_cap = int(shelter_lookup[sid]["total_capacity"])
            avail_before = max(0, tot_cap - classical_occ[sid])
            overflow = max(0, evac - avail_before)
            classical_occ[sid] = classical_occ[sid] + evac
            if overflow > 0 or c["accessibility_status"] != "Operational":
                classical_violations += 1
            classical_assignments.append(
                {
                    "zone_id": zid,
                    "district": c["district"],
                    "assigned_shelter_id": sid,
                    "distance_km": c["distance_km"],
                    "safety_rating": c["safety_rating"],
                    "accessibility_status": c["accessibility_status"],
                    "overflow_population": overflow,
                }
            )

    classical_elapsed_ms = round((time.perf_counter() - classical_t0) * 1000.0, 2)

    # Build updated shelter status table
    shelter_status_rows = []
    for _, s in shelters_df.iterrows():
        sid = str(s["shelter_id"])
        tot = int(s["total_capacity"])
        base_occ = int(s["occupied_capacity"])
        post_occ = qaoa_occ[sid]
        added = post_occ - base_occ
        remaining = max(0, tot - post_occ)
        util_pct = round((post_occ / max(1, tot)) * 100.0, 1)
        overcrowded = post_occ > tot
        shelter_status_rows.append(
            {
                "shelter_id": sid,
                "shelter_name": str(s["shelter_name"]),
                "district": str(s["district"]),
                "latitude": float(s["latitude"]),
                "longitude": float(s["longitude"]),
                "total_capacity": tot,
                "initial_occupied": base_occ,
                "newly_assigned": added,
                "projected_occupied": post_occ,
                "remaining_capacity": remaining,
                "utilization_pct": util_pct,
                "safety_rating": float(s["safety_rating"]),
                "accessibility_status": str(s["accessibility_status"]),
                "overcrowding_warning": overcrowded or util_pct >= 90.0,
                "power_backup": str(s["power_backup"]),
                "medical_aid_available": str(s["medical_aid_available"]),
            }
        )

    total_evac_needed = sum(a["evacuees_needed"] for a in qaoa_assignments)
    qaoa_overflow_total = sum(a["overflow_population"] for a in qaoa_assignments)
    classical_overflow_total = sum(a["overflow_population"] for a in classical_assignments)
    avg_q_safety = round(float(np.mean([a["safety_rating"] for a in qaoa_assignments])), 2)
    avg_c_safety = round(float(np.mean([a["safety_rating"] for a in classical_assignments])), 2)
    avg_q_dist = round(float(np.mean([a["distance_km"] for a in qaoa_assignments])), 2)
    avg_c_dist = round(float(np.mean([a["distance_km"] for a in classical_assignments])), 2)

    return {
        "module": "Shelter Allocation",
        "scenario_id": scenario_id,
        "scenario_name": str(scen_df.iloc[0]["scenario_name"]),
        "algorithm": "QUBO + Qiskit Statevector QAOA",
        "p_layers": p_layers,
        "shots": shots,
        "data_classification": "SYNTHETIC DEMONSTRATION DATA",
        "summary_metrics": {
            "zones_assigned": len(qaoa_assignments),
            "total_evacuees_targeted": total_evac_needed,
            "qaoa_sheltered_safely": total_evac_needed - qaoa_overflow_total,
            "qaoa_overflow_population": qaoa_overflow_total,
            "classical_overflow_population": classical_overflow_total,
            "qaoa_avg_safety_rating": avg_q_safety,
            "classical_avg_safety_rating": avg_c_safety,
            "qaoa_avg_distance_km": avg_q_dist,
            "classical_avg_distance_km": avg_c_dist,
            "qaoa_energy": round(total_qaoa_energy, 4),
            "exact_ground_energy": round(total_exact_energy, 4),
            "classical_energy": round(total_classical_energy, 4),
            "qaoa_constraint_violations": qaoa_violations,
            "classical_constraint_violations": classical_violations,
            "avg_approximation_ratio": round(float(np.mean([c["approximation_ratio"] for c in circuits_meta])), 4),
            "qaoa_execution_time_ms": round(sum(c["execution_time_ms"] for c in circuits_meta), 2),
            "classical_execution_time_ms": classical_elapsed_ms,
            "overcrowding_alerts_count": sum(1 for s in shelter_status_rows if s["overcrowding_warning"]),
        },
        "assignments": qaoa_assignments,
        "shelters": shelter_status_rows,
        "representative_circuit": circuits_meta[0] if circuits_meta else None,
        "all_circuits": circuits_meta,
    }
