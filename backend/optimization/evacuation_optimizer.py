"""
Module C: Quantum Evacuation Route Optimiser (NetworkX + QUBO + Qiskit QAOA)
with Classical Shortest-Distance Dijkstra Baseline Comparison.

Models the Coastal Andhra Pradesh highway graph in NetworkX, enumerates viable
multi-hop corridors from affected coastal districts to safe inland hubs, and
uses QUBO/QAOA with quadratic bottleneck-congestion penalties and blocked-road
penalties to select globally safe evacuation corridors.
"""

from __future__ import annotations

import time
from typing import Any, Dict, List, Tuple

import networkx as nx
import numpy as np
import pandas as pd

from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets
from backend.quantum.qaoa_solver import QAOAResult, solve_qubo_with_qaoa
from backend.quantum.qubo_builder import QuboProblem
from scripts.generate_datasets import LOCATIONS

INLAND_SAFE_HUBS = ["Vijayawada", "Guntur", "Rajahmundry", "Eluru", "Anakapalle"]

CONDITION_DAMAGE = {
    "Operational": 0.10,
    "Waterlogged": 0.35,
    "Damaged": 0.72,
    "Blocked": 1.00,
}


def build_road_graph(road_df: pd.DataFrame) -> nx.Graph:
    """Build a weighted NetworkX graph representing road segments for a scenario."""
    G = nx.Graph()
    for _, r in road_df.iterrows():
        u = str(r["start_location"])
        v = str(r["end_location"])
        cond = str(r["road_condition"])
        flood = float(r["flood_depth_m"])
        dist = float(r["distance_km"])
        tt = float(r["estimated_travel_time_min"])
        dmg = CONDITION_DAMAGE.get(cond, 0.5)

        # Risk-aware composite edge weight
        blocked_pen = 500.0 if cond == "Blocked" else 0.0
        risk_weight = tt + flood * 45.0 + dmg * 60.0 + blocked_pen

        G.add_edge(
            u,
            v,
            road_id=str(r["road_id"]),
            corridor_name=str(r["corridor_name"]),
            distance_km=dist,
            travel_time_min=tt,
            flood_depth_m=flood,
            road_condition=cond,
            vehicle_accessibility=str(r["vehicle_accessibility"]),
            bridge_status=str(r["bridge_status"]),
            damage_index=dmg,
            risk_weight=round(risk_weight, 2),
        )
    return G


def _evaluate_path(G: nx.Graph, path: List[str]) -> Dict[str, Any]:
    edges = []
    total_dist = 0.0
    total_time = 0.0
    max_flood = 0.0
    dmg_vals = []
    blocked_edges = 0
    damaged_edges = 0
    edge_keys: List[Tuple[str, str]] = []

    for a, b in zip(path[:-1], path[1:]):
        e = G[a][b]
        total_dist += float(e["distance_km"])
        total_time += float(e["travel_time_min"])
        max_flood = max(max_flood, float(e["flood_depth_m"]))
        dmg_vals.append(float(e["damage_index"]))
        if e["road_condition"] == "Blocked":
            blocked_edges += 1
        elif e["road_condition"] in ("Damaged", "Waterlogged"):
            damaged_edges += 1
        edge_keys.append(tuple(sorted((a, b))))
        edges.append(
            {
                "road_id": e["road_id"],
                "from": a,
                "to": b,
                "corridor_name": e["corridor_name"],
                "distance_km": e["distance_km"],
                "travel_time_min": e["travel_time_min"],
                "flood_depth_m": e["flood_depth_m"],
                "road_condition": e["road_condition"],
            }
        )

    avg_damage = float(np.mean(dmg_vals)) if dmg_vals else 0.0
    risk_score = round(
        float(
            np.clip(
                (max_flood / 2.5) * 42.0
                + avg_damage * 36.0
                + (total_time / 240.0) * 22.0
                + (25.0 if blocked_edges > 0 else 0.0),
                4.0,
                99.5,
            )
        ),
        2,
    )

    coords = [[LOCATIONS[node][0], LOCATIONS[node][1]] for node in path if node in LOCATIONS]

    return {
        "origin": path[0],
        "destination": path[-1],
        "path_nodes": path,
        "via_str": " -> ".join(path),
        "coordinates": coords,
        "edge_keys": edge_keys,
        "edges": edges,
        "total_distance_km": round(total_dist, 1),
        "estimated_travel_time_min": round(total_time, 1),
        "max_flood_depth_m": round(max_flood, 2),
        "avg_damage_index": round(avg_damage, 3),
        "route_risk_score": risk_score,
        "blocked_edge_count": blocked_edges,
        "damaged_edge_count": damaged_edges,
        "safety_status": (
            "Unsafe / Blocked"
            if blocked_edges > 0
            else ("Caution / Restricted" if max_flood >= 0.7 or avg_damage >= 0.45 else "Safe Corridor")
        ),
    }


def optimize_evacuation_routes(
    scenario_id: str = "SCN-CYC-01",
    p_layers: int = 2,
    shots: int = 1024,
) -> Dict[str, Any]:
    """
    Use NetworkX + QUBO/QAOA to select globally safe, de-conflicted evacuation
    corridors for affected coastal districts in Coastal Andhra Pradesh.
    """
    datasets, _ = load_clean_datasets()
    scen_df = assess_disaster_severity(
        datasets["disaster_scenarios"][datasets["disaster_scenarios"]["scenario_id"] == scenario_id]
    )
    if scen_df.empty:
        raise ValueError(f"Scenario '{scenario_id}' not found.")

    road_df = datasets["road_network"]
    road_sub = road_df[road_df["scenario_id"] == scenario_id].reset_index(drop=True)
    G = build_road_graph(road_sub)

    # Top 6 highest-severity coastal districts x 2 candidate corridors each = 12 qubits in a single global QUBO!
    ranked_districts = scen_df.sort_values(by="composite_severity_score", ascending=False).reset_index(drop=True)
    target_districts = list(ranked_districts["district"].iloc[:6])

    var_names: List[str] = []
    candidates: List[Dict[str, Any]] = []
    district_vars: Dict[str, List[int]] = {}
    classical_t0 = time.perf_counter()

    for d_name in target_districts:
        # Collect candidate paths to nearest safe inland hubs
        hub_paths: List[Dict[str, Any]] = []
        seen_signatures = set()

        for hub in INLAND_SAFE_HUBS:
            if not nx.has_path(G, d_name, hub):
                continue
            # Path 1: Shortest distance (typical classical baseline route)
            try:
                sp_dist = nx.shortest_path(G, d_name, hub, weight="distance_km")
                sig = tuple(sp_dist)
                if sig not in seen_signatures:
                    seen_signatures.add(sig)
                    hub_paths.append(_evaluate_path(G, sp_dist))
            except nx.NetworkXNoPath:
                pass
            # Path 2: Risk-weighted shortest path
            try:
                sp_risk = nx.shortest_path(G, d_name, hub, weight="risk_weight")
                sig = tuple(sp_risk)
                if sig not in seen_signatures:
                    seen_signatures.add(sig)
                    hub_paths.append(_evaluate_path(G, sp_risk))
            except nx.NetworkXNoPath:
                pass

        # Pick 2 distinct corridors: best by pure distance + best by lowest risk score
        if not hub_paths:
            continue
        best_dist_path = min(hub_paths, key=lambda p: p["total_distance_km"])
        best_safe_path = min(hub_paths, key=lambda p: (p["blocked_edge_count"], p["route_risk_score"], p["estimated_travel_time_min"]))

        chosen_pair = [best_dist_path]
        if best_safe_path["via_str"] != best_dist_path["via_str"]:
            chosen_pair.append(best_safe_path)
        else:
            # Find next distinct alternative corridor for genuine QUBO choice
            alts = [p for p in hub_paths if p["via_str"] != best_dist_path["via_str"]]
            alts.sort(key=lambda p: (p["blocked_edge_count"], p["route_risk_score"]))
            if alts:
                chosen_pair.append(alts[0])

        district_vars[d_name] = []
        d_sev = str(ranked_districts[ranked_districts["district"] == d_name].iloc[0]["severity_level"])
        d_pop = int(ranked_districts[ranked_districts["district"] == d_name].iloc[0]["affected_population"])

        for r_idx, p_info in enumerate(chosen_pair):
            v_idx = len(var_names)
            var_names.append(f"{d_name[:4]}_R{r_idx + 1}")
            district_vars[d_name].append(v_idx)
            candidates.append(
                {
                    "var_idx": v_idx,
                    "district": d_name,
                    "severity_level": d_sev,
                    "affected_population": d_pop,
                    **p_info,
                }
            )

    # Formulate global Corridor Selection QUBO (up to 12 qubits)
    qubo = QuboProblem(
        name=f"Evacuation_Corridors_{scenario_id}",
        variable_names=var_names,
    )

    for c in candidates:
        i = c["var_idx"]
        norm_time = c["estimated_travel_time_min"] / 180.0
        norm_risk = c["route_risk_score"] / 100.0
        blocked_pen = 7.5 * c["blocked_edge_count"]
        flood_pen = 2.2 * c["max_flood_depth_m"]
        qubo.add_linear(i, 1.4 * norm_time + 3.2 * norm_risk + flood_pen + blocked_pen)

    # Constraint 1: Exactly one evacuation corridor per district
    for d_name, idxs in district_vars.items():
        qubo.add_exact_one_penalty(idxs, penalty=8.5)

    # Constraint 2: Quadratic congestion penalty if two districts share damaged/waterlogged highway segments
    for a in range(len(candidates)):
        for b in range(a + 1, len(candidates)):
            if candidates[a]["district"] == candidates[b]["district"]:
                continue
            shared_edges = set(candidates[a]["edge_keys"]).intersection(candidates[b]["edge_keys"])
            if shared_edges:
                congestion_weight = 0.0
                for u, v in shared_edges:
                    cond = G[u][v]["road_condition"]
                    congestion_weight += 2.4 if cond != "Operational" else 0.75
                qubo.add_quadratic(candidates[a]["var_idx"], candidates[b]["var_idx"], congestion_weight)

    def _feasible_routes(bits: List[int]) -> bool:
        return all(sum(bits[idx] for idx in idxs) == 1 for idxs in district_vars.values())

    qaoa_res: QAOAResult = solve_qubo_with_qaoa(
        qubo,
        p_layers=p_layers,
        shots=shots,
        maxiter=45,
        seed=207,
        feasibility_filter=_feasible_routes,
    )

    # Classical Baseline: Independent shortest-distance Dijkstra corridor per district
    classical_bits = [0] * qubo.num_vars
    for d_name, idxs in district_vars.items():
        shortest = min(idxs, key=lambda idx: candidates[idx]["total_distance_km"])
        classical_bits[shortest] = 1
    classical_energy = qubo.evaluate(classical_bits)
    classical_elapsed_ms = round((time.perf_counter() - classical_t0) * 1000.0, 2)

    # Extract selected QAOA corridors
    q_bits = qaoa_res.best_bitstring
    recommended_routes: List[Dict[str, Any]] = []
    classical_routes: List[Dict[str, Any]] = []
    qaoa_violations = 0
    classical_violations = 0

    for d_name, idxs in district_vars.items():
        selected_q = [idx for idx in idxs if q_bits[idx] == 1]
        if len(selected_q) != 1:
            qaoa_violations += 1
            selected_q = [min(idxs, key=lambda idx: candidates[idx]["route_risk_score"])]
        q_route = candidates[selected_q[0]]
        if q_route["blocked_edge_count"] > 0:
            qaoa_violations += q_route["blocked_edge_count"]
        recommended_routes.append(
            {
                "route_id": f"QAOA-{d_name[:3].upper()}",
                "district": d_name,
                "severity_level": q_route["severity_level"],
                "affected_population": q_route["affected_population"],
                "origin": q_route["origin"],
                "destination_hub": q_route["destination"],
                "via_nodes": q_route["via_str"],
                "path_nodes": q_route["path_nodes"],
                "coordinates": q_route["coordinates"],
                "total_distance_km": q_route["total_distance_km"],
                "estimated_travel_time_min": q_route["estimated_travel_time_min"],
                "max_flood_depth_m": q_route["max_flood_depth_m"],
                "avg_damage_index": q_route["avg_damage_index"],
                "route_risk_score": q_route["route_risk_score"],
                "blocked_edge_count": q_route["blocked_edge_count"],
                "safety_status": q_route["safety_status"],
            }
        )

        selected_c = [idx for idx in idxs if classical_bits[idx] == 1][0]
        c_route = candidates[selected_c]
        if c_route["blocked_edge_count"] > 0:
            classical_violations += c_route["blocked_edge_count"]
        classical_routes.append(c_route)

    # Format full road network segments for interactive map rendering
    road_segments = []
    for _, r in road_sub.iterrows():
        road_segments.append(
            {
                "road_id": str(r["road_id"]),
                "corridor_name": str(r["corridor_name"]),
                "start_location": str(r["start_location"]),
                "end_location": str(r["end_location"]),
                "start_coords": [float(r["start_lat"]), float(r["start_lon"])],
                "end_coords": [float(r["end_lat"]), float(r["end_lon"])],
                "distance_km": float(r["distance_km"]),
                "road_condition": str(r["road_condition"]),
                "flood_depth_m": float(r["flood_depth_m"]),
                "estimated_travel_time_min": float(r["estimated_travel_time_min"]),
                "vehicle_accessibility": str(r["vehicle_accessibility"]),
                "bridge_status": str(r["bridge_status"]),
            }
        )

    blocked_roads_count = sum(1 for r in road_segments if r["road_condition"] == "Blocked")
    damaged_roads_count = sum(1 for r in road_segments if r["road_condition"] in ("Damaged", "Waterlogged"))

    return {
        "module": "Evacuation Route Optimisation",
        "scenario_id": scenario_id,
        "scenario_name": str(scen_df.iloc[0]["scenario_name"]),
        "algorithm": "NetworkX Graph + QUBO + Qiskit Statevector QAOA",
        "p_layers": p_layers,
        "shots": shots,
        "data_classification": "SYNTHETIC DEMONSTRATION DATA",
        "summary_metrics": {
            "corridors_optimized": len(recommended_routes),
            "total_road_segments": len(road_segments),
            "blocked_roads_count": blocked_roads_count,
            "damaged_or_waterlogged_count": damaged_roads_count,
            "qaoa_avg_risk_score": round(float(np.mean([r["route_risk_score"] for r in recommended_routes])), 2),
            "classical_avg_risk_score": round(float(np.mean([r["route_risk_score"] for r in classical_routes])), 2),
            "qaoa_avg_travel_time_min": round(float(np.mean([r["estimated_travel_time_min"] for r in recommended_routes])), 1),
            "classical_avg_travel_time_min": round(float(np.mean([r["estimated_travel_time_min"] for r in classical_routes])), 1),
            "qaoa_blocked_exposures": int(sum(r["blocked_edge_count"] for r in recommended_routes)),
            "classical_blocked_exposures": int(sum(r["blocked_edge_count"] for r in classical_routes)),
            "qaoa_energy": round(qaoa_res.best_energy, 4),
            "exact_ground_energy": round(qaoa_res.exact_ground_energy, 4),
            "classical_energy": round(classical_energy, 4),
            "qaoa_constraint_violations": qaoa_violations,
            "classical_constraint_violations": classical_violations,
            "approximation_ratio": qaoa_res.approximation_ratio,
            "qaoa_execution_time_ms": qaoa_res.execution_time_ms,
            "classical_execution_time_ms": classical_elapsed_ms,
        },
        "recommended_routes": recommended_routes,
        "road_segments": road_segments,
        "representative_circuit": {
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
        },
    }
