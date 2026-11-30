"""
DSSAP — Disaster Decision Support System FastAPI Backend Server
Exposes disaster monitoring, synthetic dataset exploration, and genuine
QUBO / Qiskit QAOA optimisation endpoints for Resource Allocation,
Shelter Allocation, and Evacuation Route Planning.
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

import numpy as np
import pandas as pd
import qiskit
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.core.data_loader import (
    DATA_DIR,
    DATASET_REGISTRY,
    ensure_datasets_exist,
    get_dataset_path,
    list_dataset_summaries,
    load_raw_dataset,
)
from backend.core.ml_models import get_disaster_intelligence, run_ml_evaluation
from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets
from backend.optimization.evacuation_optimizer import optimize_evacuation_routes
from backend.optimization.resource_optimizer import (
    RESOURCE_DEMAND_COLUMN,
    optimize_resource_allocation,
)
from backend.optimization.shelter_optimizer import optimize_shelter_allocation
from scripts.generate_datasets import DATA_CLASSIFICATION, generate_all_datasets


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    ensure_datasets_exist()
    yield


app = FastAPI(
    title="DSSAP — Disaster Decision Support System API",
    description=(
        "Quantum-powered disaster management, emergency resource allocation, "
        "shelter allocation, and evacuation route optimisation API for Coastal Andhra Pradesh."
    ),
    version="1.0.0",
    lifespan=_lifespan,
)

_extra_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://rishitha1215.github.io",
        *_extra_origins,
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# In-memory cache of executed optimization runs keyed by (scenario_id, module)
_OPTIMIZATION_CACHE: Dict[str, Dict[str, Any]] = {}


class ResourceOptimizeRequest(BaseModel):
    scenario_id: str = Field(default="SCN-CYC-01", min_length=3, max_length=32)
    resource_type: Optional[str] = Field(default=None, max_length=48)
    p_layers: int = Field(default=2, ge=1, le=3)
    shots: int = Field(default=1024, ge=128, le=4096)


class ShelterOptimizeRequest(BaseModel):
    scenario_id: str = Field(default="SCN-CYC-01", min_length=3, max_length=32)
    p_layers: int = Field(default=2, ge=1, le=3)
    shots: int = Field(default=1024, ge=128, le=4096)


class EvacuationOptimizeRequest(BaseModel):
    scenario_id: str = Field(default="SCN-CYC-01", min_length=3, max_length=32)
    p_layers: int = Field(default=2, ge=1, le=3)
    shots: int = Field(default=1024, ge=128, le=4096)


class RunAllRequest(BaseModel):
    scenario_id: str = Field(default="SCN-CYC-01", min_length=3, max_length=32)
    p_layers: int = Field(default=2, ge=1, le=3)
    shots: int = Field(default=1024, ge=128, le=4096)


def _validate_scenario_id(scenario_id: str, datasets: Dict[str, pd.DataFrame]) -> None:
    valid_ids = set(datasets["disaster_scenarios"]["scenario_id"].unique().tolist())
    if scenario_id not in valid_ids:
        raise HTTPException(
            status_code=404,
            detail=f"Scenario '{scenario_id}' not found. Valid scenarios: {sorted(valid_ids)}",
        )


def _cache_store(scenario_id: str, module_key: str, payload: Dict[str, Any]) -> None:
    payload_with_ts = {
        **payload,
        "computed_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    _OPTIMIZATION_CACHE.setdefault(scenario_id, {})[module_key] = payload_with_ts


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    ensure_datasets_exist()
    return {
        "status": "operational",
        "service": "DSSAP — Disaster Decision Support System FastAPI Backend",
        "qiskit_version": qiskit.__version__,
        "quantum_simulator": "Qiskit Local Statevector QAOA Simulator",
        "datasets_available": len(DATASET_REGISTRY),
        "data_classification": DATA_CLASSIFICATION,
    }


@app.get("/api/scenarios")
def get_scenarios() -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    scen_df = assess_disaster_severity(datasets["disaster_scenarios"])
    scenarios = []
    for sid, group in scen_df.groupby("scenario_id", sort=False):
        crit_count = int((group["severity_level"] == "Critical").sum())
        high_count = int((group["severity_level"] == "High").sum())
        scenarios.append(
            {
                "scenario_id": str(sid),
                "scenario_name": str(group.iloc[0]["scenario_name"]),
                "disaster_type": str(group.iloc[0]["disaster_type"]),
                "districts_affected": int(len(group)),
                "total_affected_population": int(group["affected_population"].sum()),
                "peak_rainfall_mm": round(float(group["rainfall_mm"].max()), 1),
                "peak_wind_speed_kmph": round(float(group["wind_speed_kmph"].max()), 1),
                "peak_flood_depth_m": round(float(group["flood_depth_m"].max()), 2),
                "critical_districts": crit_count,
                "high_risk_districts": high_count,
                "avg_severity_score": round(float(group["composite_severity_score"].mean()), 1),
                "data_classification": DATA_CLASSIFICATION,
            }
        )
    return {"scenarios": scenarios, "data_classification": DATA_CLASSIFICATION}


@app.get("/api/overview")
def get_overview(scenario_id: str = Query(default="SCN-CYC-01")) -> Dict[str, Any]:
    datasets, quality_reports = load_clean_datasets()
    _validate_scenario_id(scenario_id, datasets)

    scen_sub = assess_disaster_severity(
        datasets["disaster_scenarios"][datasets["disaster_scenarios"]["scenario_id"] == scenario_id]
    ).sort_values(by="composite_severity_score", ascending=False)
    pop_sub = datasets["affected_population"][datasets["affected_population"]["scenario_id"] == scenario_id]
    inv_df = datasets["resource_inventory"]
    shelters_df = datasets["shelter_capacity"]
    roads_sub = datasets["road_network"][datasets["road_network"]["scenario_id"] == scenario_id]

    total_affected = int(scen_sub["affected_population"].sum())
    total_vulnerable = int(pop_sub["vulnerable_population"].sum())
    operational_shelters = shelters_df[shelters_df["accessibility_status"] == "Operational"]
    total_shelter_cap = int(shelters_df["total_capacity"].sum())
    avail_shelter_cap = int(shelters_df["available_capacity"].sum())
    blocked_roads = roads_sub[roads_sub["road_condition"] == "Blocked"]
    damaged_roads = roads_sub[roads_sub["road_condition"].isin(["Damaged", "Waterlogged"])]

    # Resource summary grouped by type
    resource_totals = []
    for r_type, grp in inv_df.groupby("resource_type", sort=False):
        demand_col = RESOURCE_DEMAND_COLUMN.get(str(r_type))
        tot_demand = int(pop_sub[demand_col].sum()) if demand_col and demand_col in pop_sub.columns else 0
        tot_avail = int(grp["available_quantity"].sum())
        resource_totals.append(
            {
                "resource_type": str(r_type),
                "unit": str(grp.iloc[0]["unit"]),
                "available_quantity": tot_avail,
                "estimated_demand": tot_demand,
                "operational_depots": int((grp["operational_status"] == "Operational").sum()),
                "total_depots": int(len(grp)),
                "supply_ratio_pct": round((tot_avail / max(1, tot_demand)) * 100.0, 1),
            }
        )

    # Critical operational alerts derived purely from dataset thresholds
    alerts: List[Dict[str, Any]] = []
    for _, row in scen_sub[scen_sub["severity_level"] == "Critical"].iterrows():
        alerts.append(
            {
                "id": f"ALT-DIST-{row['district'][:3].upper()}",
                "severity": "Critical",
                "category": "District Impact",
                "location": str(row["district"]),
                "message": (
                    f"{row['district']} under {row['disaster_type']}: "
                    f"{row['rainfall_mm']} mm rain, {row['wind_speed_kmph']} km/h winds, "
                    f"{row['flood_depth_m']} m flood depth."
                ),
            }
        )
    for _, row in blocked_roads.iterrows():
        alerts.append(
            {
                "id": f"ALT-RD-{row['road_id']}",
                "severity": "Critical",
                "category": "Road Blockage",
                "location": f"{row['start_location']} - {row['end_location']}",
                "message": (
                    f"{row['corridor_name']} ({row['road_id']}) blocked with "
                    f"{row['flood_depth_m']} m floodwater; bridge status: {row['bridge_status']}."
                ),
            }
        )
    for _, row in shelters_df[shelters_df["accessibility_status"] != "Operational"].head(3).iterrows():
        alerts.append(
            {
                "id": f"ALT-SHL-{row['shelter_id']}",
                "severity": "Warning",
                "category": "Shelter Access",
                "location": str(row["district"]),
                "message": f"{row['shelter_name']} marked {row['accessibility_status']} (safety {row['safety_rating']}/10).",
            }
        )

    # Cached optimization statuses
    scen_cache = _OPTIMIZATION_CACHE.get(scenario_id, {})
    opt_status = {
        "resources": {
            "completed": "resources" in scen_cache,
            "computed_at_utc": scen_cache["resources"]["computed_at_utc"] if "resources" in scen_cache else None,
            "qaoa_coverage_pct": scen_cache["resources"]["summary_metrics"]["avg_demand_coverage_qaoa_pct"] if "resources" in scen_cache else None,
        },
        "shelters": {
            "completed": "shelters" in scen_cache,
            "computed_at_utc": scen_cache["shelters"]["computed_at_utc"] if "shelters" in scen_cache else None,
            "qaoa_overflow": scen_cache["shelters"]["summary_metrics"]["qaoa_overflow_population"] if "shelters" in scen_cache else None,
        },
        "evacuation": {
            "completed": "evacuation" in scen_cache,
            "computed_at_utc": scen_cache["evacuation"]["computed_at_utc"] if "evacuation" in scen_cache else None,
            "qaoa_avg_risk": scen_cache["evacuation"]["summary_metrics"]["qaoa_avg_risk_score"] if "evacuation" in scen_cache else None,
        },
    }

    # Map layers data
    depot_markers = (
        inv_df.groupby(["storage_location", "depot_city", "latitude", "longitude"], as_index=False)
        .agg(
            resource_lines=("resource_id", "count"),
            operational_lines=("operational_status", lambda s: int((s == "Operational").sum())),
        )
        .to_dict(orient="records")
    )

    return {
        "scenario": {
            "scenario_id": scenario_id,
            "scenario_name": str(scen_sub.iloc[0]["scenario_name"]),
            "disaster_type": str(scen_sub.iloc[0]["disaster_type"]),
            "data_classification": DATA_CLASSIFICATION,
        },
        "kpis": {
            "total_affected_population": total_affected,
            "total_vulnerable_population": total_vulnerable,
            "critical_districts_count": int((scen_sub["severity_level"] == "Critical").sum()),
            "total_districts_monitored": int(len(scen_sub)),
            "active_shelters_count": int(len(operational_shelters)),
            "total_shelters_count": int(len(shelters_df)),
            "available_shelter_capacity": avail_shelter_cap,
            "total_shelter_capacity": total_shelter_cap,
            "blocked_roads_count": int(len(blocked_roads)),
            "damaged_roads_count": int(len(damaged_roads)),
            "total_resource_depots": int(inv_df["storage_location"].nunique()),
            "avg_response_time_min": round(float(scen_sub["estimated_response_time_min"].mean()), 1),
        },
        "districts": scen_sub[
            [
                "district",
                "latitude",
                "longitude",
                "rainfall_mm",
                "wind_speed_kmph",
                "flood_depth_m",
                "affected_population",
                "severity_level",
                "composite_severity_score",
                "estimated_response_time_min",
            ]
        ].to_dict(orient="records"),
        "resource_totals": resource_totals,
        "alerts": alerts[:10],
        "optimization_status": opt_status,
        "map_data": {
            "depots": depot_markers,
            "shelters": shelters_df[
                [
                    "shelter_id",
                    "shelter_name",
                    "district",
                    "latitude",
                    "longitude",
                    "total_capacity",
                    "available_capacity",
                    "safety_rating",
                    "accessibility_status",
                ]
            ].to_dict(orient="records"),
            "roads": [
                {
                    "road_id": str(r["road_id"]),
                    "corridor_name": str(r["corridor_name"]),
                    "start_location": str(r["start_location"]),
                    "end_location": str(r["end_location"]),
                    "start_coords": [float(r["start_lat"]), float(r["start_lon"])],
                    "end_coords": [float(r["end_lat"]), float(r["end_lon"])],
                    "road_condition": str(r["road_condition"]),
                    "flood_depth_m": float(r["flood_depth_m"]),
                    "distance_km": float(r["distance_km"]),
                    "estimated_travel_time_min": float(r["estimated_travel_time_min"]),
                }
                for _, r in roads_sub.iterrows()
            ],
            "recommended_routes": (
                scen_cache["evacuation"]["recommended_routes"]
                if "evacuation" in scen_cache
                else []
            ),
        },
        "data_quality": {
            "total_imputed_values": sum(r["missing_values_before"] for r in quality_reports.values()),
            "validated_datasets": len(quality_reports),
        },
    }


@app.get("/api/monitoring")
def get_disaster_monitoring(scenario_id: str = Query(default="SCN-CYC-01")) -> Dict[str, Any]:
    datasets, quality_reports = load_clean_datasets()
    _validate_scenario_id(scenario_id, datasets)

    scen_sub = assess_disaster_severity(
        datasets["disaster_scenarios"][datasets["disaster_scenarios"]["scenario_id"] == scenario_id]
    )
    weather_sub = datasets["weather_conditions"][datasets["weather_conditions"]["scenario_id"] == scenario_id]
    pop_sub = datasets["affected_population"][datasets["affected_population"]["scenario_id"] == scenario_id]

    merged = (
        scen_sub.merge(
            weather_sub[
                [
                    "district",
                    "rainfall_mm_hr",
                    "barometric_pressure_hpa",
                    "storm_surge_m",
                    "visibility_km",
                    "humidity_pct",
                    "advisory_status",
                ]
            ],
            on="district",
            how="left",
        )
        .merge(
            pop_sub[
                [
                    "district",
                    "zone_name",
                    "vulnerable_population",
                    "evacuation_priority",
                ]
            ],
            on="district",
            how="left",
        )
        .sort_values(by="composite_severity_score", ascending=False)
    )

    return {
        "scenario_id": scenario_id,
        "scenario_name": str(merged.iloc[0]["scenario_name"]),
        "disaster_type": str(merged.iloc[0]["disaster_type"]),
        "data_classification": DATA_CLASSIFICATION,
        "districts": merged.to_dict(orient="records"),
        "summary": {
            "max_rainfall_mm": round(float(merged["rainfall_mm"].max()), 1),
            "max_wind_speed_kmph": round(float(merged["wind_speed_kmph"].max()), 1),
            "max_flood_depth_m": round(float(merged["flood_depth_m"].max()), 2),
            "min_pressure_hpa": round(float(merged["barometric_pressure_hpa"].min()), 1),
            "total_affected_population": int(merged["affected_population"].sum()),
            "total_vulnerable_population": int(merged["vulnerable_population"].sum()),
        },
        "data_quality_report": {
            "disaster_scenarios": quality_reports["disaster_scenarios"],
            "weather_conditions": quality_reports["weather_conditions"],
        },
    }


@app.get("/api/ml/intelligence")
def get_ml_disaster_intelligence(scenario_id: str = Query(default="SCN-CYC-01")) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(scenario_id, datasets)
    return get_disaster_intelligence(scenario_id)


@app.get("/api/ml/evaluation")
def get_ml_model_evaluation() -> Dict[str, Any]:
    return run_ml_evaluation()


@app.post("/api/optimize/resources")
def run_resource_optimization(req: ResourceOptimizeRequest) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(req.scenario_id, datasets)
    if req.resource_type and req.resource_type not in RESOURCE_DEMAND_COLUMN:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid resource_type '{req.resource_type}'. Valid types: {list(RESOURCE_DEMAND_COLUMN.keys())}",
        )
    result = optimize_resource_allocation(
        scenario_id=req.scenario_id,
        resource_type=req.resource_type,
        p_layers=req.p_layers,
        shots=req.shots,
    )
    if req.resource_type is None:
        _cache_store(req.scenario_id, "resources", result)
    return result


@app.post("/api/optimize/shelters")
def run_shelter_optimization(req: ShelterOptimizeRequest) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(req.scenario_id, datasets)
    result = optimize_shelter_allocation(
        scenario_id=req.scenario_id,
        p_layers=req.p_layers,
        shots=req.shots,
    )
    _cache_store(req.scenario_id, "shelters", result)
    return result


@app.post("/api/optimize/evacuation")
def run_evacuation_optimization(req: EvacuationOptimizeRequest) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(req.scenario_id, datasets)
    result = optimize_evacuation_routes(
        scenario_id=req.scenario_id,
        p_layers=req.p_layers,
        shots=req.shots,
    )
    _cache_store(req.scenario_id, "evacuation", result)
    return result


@app.post("/api/optimize/run-all")
def run_all_optimizations(req: RunAllRequest) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(req.scenario_id, datasets)

    res_out = optimize_resource_allocation(req.scenario_id, None, req.p_layers, req.shots)
    shl_out = optimize_shelter_allocation(req.scenario_id, req.p_layers, req.shots)
    evc_out = optimize_evacuation_routes(req.scenario_id, req.p_layers, req.shots)

    _cache_store(req.scenario_id, "resources", res_out)
    _cache_store(req.scenario_id, "shelters", shl_out)
    _cache_store(req.scenario_id, "evacuation", evc_out)

    return _build_analytics_payload(req.scenario_id)


def _build_analytics_payload(scenario_id: str) -> Dict[str, Any]:
    scen_cache = _OPTIMIZATION_CACHE.get(scenario_id, {})
    if "resources" not in scen_cache:
        _cache_store(scenario_id, "resources", optimize_resource_allocation(scenario_id, None, 2, 1024))
    if "shelters" not in scen_cache:
        _cache_store(scenario_id, "shelters", optimize_shelter_allocation(scenario_id, 2, 1024))
    if "evacuation" not in scen_cache:
        _cache_store(scenario_id, "evacuation", optimize_evacuation_routes(scenario_id, 2, 1024))

    scen_cache = _OPTIMIZATION_CACHE[scenario_id]
    r_m = scen_cache["resources"]["summary_metrics"]
    s_m = scen_cache["shelters"]["summary_metrics"]
    e_m = scen_cache["evacuation"]["summary_metrics"]

    comparison_table = [
        {
            "module": "Resource Allocation",
            "qubits_per_circuit": 8,
            "qaoa_objective_energy": r_m["total_qaoa_energy"],
            "classical_objective_energy": r_m["total_classical_energy"],
            "exact_ground_energy": r_m["total_exact_ground_energy"],
            "qaoa_violations": r_m["qaoa_constraint_violations"],
            "classical_violations": r_m["classical_constraint_violations"],
            "qaoa_utilization_pct": r_m["avg_demand_coverage_qaoa_pct"],
            "classical_utilization_pct": r_m["avg_demand_coverage_classical_pct"],
            "approximation_ratio": r_m["avg_approximation_ratio"],
            "qaoa_execution_ms": r_m["qaoa_execution_time_ms"],
            "classical_execution_ms": r_m["classical_execution_time_ms"],
        },
        {
            "module": "Shelter Allocation",
            "qubits_per_circuit": 12,
            "qaoa_objective_energy": s_m["qaoa_energy"],
            "classical_objective_energy": s_m["classical_energy"],
            "exact_ground_energy": s_m["exact_ground_energy"],
            "qaoa_violations": s_m["qaoa_constraint_violations"],
            "classical_violations": s_m["classical_constraint_violations"],
            "qaoa_utilization_pct": round(
                (s_m["qaoa_sheltered_safely"] / max(1, s_m["total_evacuees_targeted"])) * 100.0, 2
            ),
            "classical_utilization_pct": round(
                ((s_m["total_evacuees_targeted"] - s_m["classical_overflow_population"]) / max(1, s_m["total_evacuees_targeted"])) * 100.0,
                2,
            ),
            "approximation_ratio": s_m["avg_approximation_ratio"],
            "qaoa_execution_ms": s_m["qaoa_execution_time_ms"],
            "classical_execution_ms": s_m["classical_execution_time_ms"],
        },
        {
            "module": "Evacuation Routing",
            "qubits_per_circuit": scen_cache["evacuation"]["representative_circuit"]["num_qubits"],
            "qaoa_objective_energy": e_m["qaoa_energy"],
            "classical_objective_energy": e_m["classical_energy"],
            "exact_ground_energy": e_m["exact_ground_energy"],
            "qaoa_violations": e_m["qaoa_constraint_violations"],
            "classical_violations": e_m["classical_constraint_violations"],
            "qaoa_utilization_pct": round(100.0 - e_m["qaoa_avg_risk_score"], 2),
            "classical_utilization_pct": round(100.0 - e_m["classical_avg_risk_score"], 2),
            "approximation_ratio": e_m["approximation_ratio"],
            "qaoa_execution_ms": e_m["qaoa_execution_time_ms"],
            "classical_execution_ms": e_m["classical_execution_time_ms"],
        },
    ]

    return {
        "scenario_id": scenario_id,
        "scenario_name": scen_cache["resources"]["scenario_name"],
        "qiskit_version": qiskit.__version__,
        "simulator_backend": "Qiskit Local Statevector QAOA Simulator",
        "data_classification": DATA_CLASSIFICATION,
        "comparison": comparison_table,
        "aggregates": {
            "total_qaoa_violations": sum(row["qaoa_violations"] for row in comparison_table),
            "total_classical_violations": sum(row["classical_violations"] for row in comparison_table),
            "avg_approximation_ratio": round(
                float(np.mean([row["approximation_ratio"] for row in comparison_table])), 4
            ),
            "total_qaoa_execution_ms": round(sum(row["qaoa_execution_ms"] for row in comparison_table), 2),
            "total_classical_execution_ms": round(
                sum(row["classical_execution_ms"] for row in comparison_table), 2
            ),
            "resource_coverage_gain_pct": round(
                r_m["avg_demand_coverage_qaoa_pct"] - r_m["avg_demand_coverage_classical_pct"], 2
            ),
            "evacuation_risk_reduction_pts": round(
                e_m["classical_avg_risk_score"] - e_m["qaoa_avg_risk_score"], 2
            ),
            "shelter_overflow_reduction": int(
                s_m["classical_overflow_population"] - s_m["qaoa_overflow_population"]
            ),
        },
        "circuits": {
            "resources": scen_cache["resources"]["representative_circuit"],
            "shelters": scen_cache["shelters"]["representative_circuit"],
            "evacuation": scen_cache["evacuation"]["representative_circuit"],
        },
    }


@app.get("/api/analytics")
def get_quantum_analytics(scenario_id: str = Query(default="SCN-CYC-01")) -> Dict[str, Any]:
    datasets, _ = load_clean_datasets()
    _validate_scenario_id(scenario_id, datasets)
    return _build_analytics_payload(scenario_id)


@app.get("/api/datasets")
def get_datasets_list() -> Dict[str, Any]:
    return {
        "datasets": list_dataset_summaries(),
        "data_classification": DATA_CLASSIFICATION,
    }


@app.get("/api/datasets/{dataset_key}")
def get_dataset_records(
    dataset_key: str,
    search: Optional[str] = Query(default=None, max_length=120),
    scenario_id: Optional[str] = Query(default=None, max_length=32),
    district: Optional[str] = Query(default=None, max_length=64),
    limit: int = Query(default=200, ge=1, le=500),
) -> Dict[str, Any]:
    if dataset_key not in DATASET_REGISTRY:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_key}' not found.")

    raw_df = load_raw_dataset(dataset_key)
    cleaned_map, quality_reports = load_clean_datasets()
    clean_df = cleaned_map[dataset_key]

    filtered = clean_df.copy()
    if scenario_id and "scenario_id" in filtered.columns:
        filtered = filtered[filtered["scenario_id"] == scenario_id]
    if district and "district" in filtered.columns:
        filtered = filtered[filtered["district"] == district]
    if search:
        q = search.strip().lower()
        mask = filtered.astype(str).apply(lambda col: col.str.lower().str.contains(q, regex=False)).any(axis=1)
        filtered = filtered[mask]

    numeric_stats = []
    for col in clean_df.select_dtypes(include=[np.number]).columns:
        if col in ("latitude", "longitude", "start_lat", "start_lon", "end_lat", "end_lon"):
            continue
        series = clean_df[col]
        numeric_stats.append(
            {
                "column": str(col),
                "min": round(float(series.min()), 2),
                "mean": round(float(series.mean()), 2),
                "median": round(float(series.median()), 2),
                "max": round(float(series.max()), 2),
            }
        )

    column_dtypes = {str(col): str(dtype) for col, dtype in clean_df.dtypes.items()}
    records = filtered.head(limit).replace({np.nan: None}).to_dict(orient="records")
    meta = DATASET_REGISTRY[dataset_key]

    return {
        "key": dataset_key,
        "filename": meta["filename"],
        "title": meta["title"],
        "description": meta["description"],
        "data_classification": DATA_CLASSIFICATION,
        "total_rows": int(len(clean_df)),
        "filtered_rows": int(len(filtered)),
        "columns": list(clean_df.columns),
        "column_dtypes": column_dtypes,
        "raw_missing_values": int(raw_df.isna().sum().sum()),
        "quality_report": quality_reports[dataset_key],
        "numeric_stats": numeric_stats[:8],
        "records": records,
    }


@app.get("/api/datasets/{dataset_key}/download")
def download_dataset_csv(dataset_key: str) -> FileResponse:
    if dataset_key not in DATASET_REGISTRY:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_key}' not found.")
    path = get_dataset_path(dataset_key)
    filename = DATASET_REGISTRY[dataset_key]["filename"]
    return FileResponse(
        path=str(path),
        media_type="text/csv",
        filename=filename,
    )


@app.post("/api/datasets/regenerate")
def regenerate_datasets() -> Dict[str, Any]:
    counts = generate_all_datasets(DATA_DIR)
    _OPTIMIZATION_CACHE.clear()
    return {
        "status": "regenerated",
        "files": counts,
        "data_classification": DATA_CLASSIFICATION,
    }
