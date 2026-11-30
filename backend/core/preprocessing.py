"""
Data preprocessing, missing-value imputation, validation, and Scikit-learn
based composite disaster severity scoring for DSSAP — Disaster Decision Support System.
"""

from __future__ import annotations

from typing import Any, Dict, Tuple

import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler

from backend.core.data_loader import load_raw_dataset


def clean_dataframe(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Impute missing numeric columns with median and categorical columns with mode,
    returning the cleaned DataFrame and a data-quality report.
    """
    cleaned = df.copy()
    missing_before = int(cleaned.isna().sum().sum())
    imputed_columns: Dict[str, int] = {}

    for col in cleaned.columns:
        null_count = int(cleaned[col].isna().sum())
        if null_count == 0:
            continue
        if pd.api.types.is_numeric_dtype(cleaned[col]):
            median_val = float(cleaned[col].median())
            cleaned[col] = cleaned[col].fillna(round(median_val, 2))
        else:
            mode_series = cleaned[col].mode()
            fill_val = str(mode_series.iloc[0]) if not mode_series.empty else "Unknown"
            cleaned[col] = cleaned[col].fillna(fill_val)
        imputed_columns[col] = null_count

    return cleaned, {
        "missing_values_before": missing_before,
        "missing_values_after": int(cleaned.isna().sum().sum()),
        "imputed_columns": imputed_columns,
        "row_count": int(len(cleaned)),
    }


def load_clean_datasets() -> Tuple[Dict[str, pd.DataFrame], Dict[str, Any]]:
    """Load and clean all 7 synthetic datasets with per-dataset validation reports."""
    keys = [
        "disaster_scenarios",
        "resource_inventory",
        "affected_population",
        "shelter_capacity",
        "road_network",
        "evacuation_routes",
        "weather_conditions",
    ]
    cleaned_map: Dict[str, pd.DataFrame] = {}
    reports: Dict[str, Any] = {}

    for key in keys:
        raw = load_raw_dataset(key)
        clean_df, report = clean_dataframe(raw)
        cleaned_map[key] = clean_df
        reports[key] = report

    # Enforce logical consistency on shelter available_capacity
    shelters = cleaned_map["shelter_capacity"]
    shelters["available_capacity"] = np.maximum(
        0, shelters["total_capacity"] - shelters["occupied_capacity"]
    )
    cleaned_map["shelter_capacity"] = shelters

    return cleaned_map, reports


def assess_disaster_severity(scenario_df: pd.DataFrame) -> pd.DataFrame:
    """
    Compute a normalized 0-100 composite severity index using Scikit-learn MinMaxScaler
    over rainfall, wind speed, flood depth, and affected population.
    """
    df = scenario_df.copy()
    if df.empty:
        return df

    features = df[
        ["rainfall_mm", "wind_speed_kmph", "flood_depth_m", "affected_population"]
    ].astype(float)

    # Anchor scale against physical cyclone reference bounds so single-scenario
    # normalization remains consistent across districts
    ref_bounds = np.array(
        [
            [0.0, 0.0, 0.0, 0.0],
            [400.0, 200.0, 3.8, 70000.0],
        ]
    )
    scaler = MinMaxScaler()
    scaler.fit(ref_bounds)
    norm = np.clip(scaler.transform(features.to_numpy()), 0.0, 1.0)

    weights = np.array([0.28, 0.22, 0.30, 0.20])
    composite = np.round((norm @ weights) * 100.0, 2)
    df["composite_severity_score"] = composite

    def _band(val: float) -> str:
        if val >= 62.0:
            return "Critical"
        if val >= 44.0:
            return "High"
        if val >= 28.0:
            return "Moderate"
        return "Low"

    df["computed_risk_band"] = [ _band(float(v)) for v in composite ]
    return df
