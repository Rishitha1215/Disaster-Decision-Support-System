"""
Dataset loader and schema validator for DSSAP — Disaster Decision Support System.
Ensures all 7 synthetic CSV datasets exist, handles missing values cleanly,
and enforces strict path confinement for CSV downloads.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List

import pandas as pd

from scripts.generate_datasets import generate_all_datasets

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = PROJECT_ROOT / "data"

DATASET_REGISTRY: Dict[str, Dict[str, Any]] = {
    "disaster_scenarios": {
        "filename": "disaster_scenarios.csv",
        "title": "Disaster Scenarios",
        "description": "Simulated cyclone and flood intensity metrics across Coastal Andhra Pradesh districts.",
        "required_columns": [
            "scenario_id",
            "district",
            "disaster_type",
            "rainfall_mm",
            "wind_speed_kmph",
            "flood_depth_m",
            "affected_population",
            "severity_level",
            "estimated_response_time_min",
        ],
    },
    "resource_inventory": {
        "filename": "resource_inventory.csv",
        "title": "Resource Inventory",
        "description": "Pre-positioned relief supplies, rescue teams, ambulances, and water pumps at regional depots.",
        "required_columns": [
            "resource_id",
            "resource_type",
            "available_quantity",
            "unit",
            "storage_location",
            "transportation_capacity",
            "operational_status",
            "replenishment_time_hours",
        ],
    },
    "affected_population": {
        "filename": "affected_population.csv",
        "title": "Affected Population & Demand",
        "description": "District coastal zone impact estimates and computed emergency resource demand.",
        "required_columns": [
            "zone_id",
            "scenario_id",
            "district",
            "affected_population",
            "vulnerable_population",
            "evacuation_priority",
        ],
    },
    "shelter_capacity": {
        "filename": "shelter_capacity.csv",
        "title": "Emergency Shelters",
        "description": "Cyclone shelters and multipurpose relief centres with occupancy, safety rating, and accessibility.",
        "required_columns": [
            "shelter_id",
            "shelter_name",
            "district",
            "total_capacity",
            "occupied_capacity",
            "available_capacity",
            "distance_from_affected_area_km",
            "safety_rating",
            "accessibility_status",
        ],
    },
    "road_network": {
        "filename": "road_network.csv",
        "title": "Road Network Graph",
        "description": "National and state highway segments with simulated flood depth, road condition, and accessibility.",
        "required_columns": [
            "road_id",
            "scenario_id",
            "start_location",
            "end_location",
            "distance_km",
            "road_condition",
            "flood_depth_m",
            "estimated_travel_time_min",
            "vehicle_accessibility",
        ],
    },
    "evacuation_routes": {
        "filename": "evacuation_routes.csv",
        "title": "Evacuation Corridors",
        "description": "Multi-hop coastal-to-inland evacuation routes with risk scores and hourly throughput capacity.",
        "required_columns": [
            "route_id",
            "scenario_id",
            "origin_district",
            "destination_hub",
            "total_distance_km",
            "estimated_travel_time_min",
            "route_risk_score",
            "accessibility_status",
        ],
    },
    "weather_conditions": {
        "filename": "weather_conditions.csv",
        "title": "Weather Conditions",
        "description": "Simulated barometric pressure, rainfall rate, wind speed, storm surge, and visibility readings.",
        "required_columns": [
            "weather_id",
            "scenario_id",
            "district",
            "rainfall_mm_hr",
            "wind_speed_kmph",
            "barometric_pressure_hpa",
            "storm_surge_m",
            "advisory_status",
        ],
    },
}


def ensure_datasets_exist() -> None:
    """Generate datasets automatically if any required CSV file is missing."""
    missing = [
        meta["filename"]
        for meta in DATASET_REGISTRY.values()
        if not (DATA_DIR / meta["filename"]).exists()
    ]
    if missing:
        generate_all_datasets(DATA_DIR)


def get_dataset_path(dataset_key: str) -> Path:
    """Resolve dataset key strictly via allowlisted registry with boundary check."""
    if dataset_key not in DATASET_REGISTRY:
        raise KeyError(f"Unknown dataset '{dataset_key}'")
    filename = DATASET_REGISTRY[dataset_key]["filename"]
    resolved = (DATA_DIR / filename).resolve()
    base = DATA_DIR.resolve()
    if not str(resolved).startswith(str(base) + "/"):
        raise ValueError("Invalid dataset file path")
    return resolved


def load_raw_dataset(dataset_key: str) -> pd.DataFrame:
    """Load raw CSV dataset and validate required schema columns."""
    ensure_datasets_exist()
    path = get_dataset_path(dataset_key)
    df = pd.read_csv(path)
    required = DATASET_REGISTRY[dataset_key]["required_columns"]
    missing_cols = [c for c in required if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset '{dataset_key}' missing required columns: {missing_cols}")
    return df


def list_dataset_summaries() -> List[Dict[str, Any]]:
    """Return metadata, row counts, and missing-value statistics for all datasets."""
    ensure_datasets_exist()
    summaries = []
    for key, meta in DATASET_REGISTRY.items():
        df = load_raw_dataset(key)
        missing_cells = int(df.isna().sum().sum())
        summaries.append(
            {
                "key": key,
                "filename": meta["filename"],
                "title": meta["title"],
                "description": meta["description"],
                "row_count": int(len(df)),
                "column_count": int(len(df.columns)),
                "columns": list(df.columns),
                "missing_values_detected": missing_cells,
                "data_classification": "SYNTHETIC DEMONSTRATION DATA",
            }
        )
    return summaries
