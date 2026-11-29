"""
Real Scikit-learn Machine Learning Prediction & Evaluation Engine for DSSAP.
Trains cross-validated classification (disaster severity band) and regression
(shelter demand & emergency response time) models directly on the loaded
synthetic Coastal Andhra Pradesh datasets.
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    root_mean_squared_error,
)
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_predict

from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets

FEATURE_COLUMNS = [
    "rainfall_mm",
    "wind_speed_kmph",
    "flood_depth_m",
    "affected_population",
    "barometric_pressure_hpa",
    "storm_surge_m",
]


def _build_ml_feature_frame() -> pd.DataFrame:
    datasets, _ = load_clean_datasets()
    scen = assess_disaster_severity(datasets["disaster_scenarios"])
    weather = datasets["weather_conditions"]
    pop = datasets["affected_population"]
    roads = datasets["road_network"]

    # Compute infrastructure vulnerability per (scenario_id, district) from adjacent road conditions
    infra_scores: Dict[tuple[str, str], float] = {}
    for (sid, _), grp in roads.groupby(["scenario_id", "start_location"]):
        pass
    for sid, grp in roads.groupby("scenario_id"):
        districts = set(grp["start_location"]).union(set(grp["end_location"]))
        for dist in districts:
            adj = grp[(grp["start_location"] == dist) | (grp["end_location"] == dist)]
            if adj.empty:
                infra_scores[(str(sid), str(dist))] = 20.0
                continue
            blocked = int((adj["road_condition"] == "Blocked").sum())
            damaged = int((adj["road_condition"].isin(["Damaged", "Waterlogged"])).sum())
            avg_flood = float(adj["flood_depth_m"].mean())
            vuln = min(100.0, round((blocked * 35.0 + damaged * 18.0 + avg_flood * 22.0) / max(1, len(adj)) * 2.1, 1))
            infra_scores[(str(sid), str(dist))] = vuln

    # Historical/multi-scenario high-severity frequency per district across the 4-scenario catalog
    hist_freq = (
        scen.groupby("district")
        .apply(lambda g: int((g["severity_level"].isin(["Critical", "High"])).sum()), include_groups=False)
        .to_dict()
    )

    merged = (
        scen.merge(
            weather[
                [
                    "scenario_id",
                    "district",
                    "rainfall_mm_hr",
                    "barometric_pressure_hpa",
                    "storm_surge_m",
                    "visibility_km",
                    "humidity_pct",
                    "advisory_status",
                ]
            ],
            on=["scenario_id", "district"],
            how="left",
        )
        .merge(
            pop[
                [
                    "scenario_id",
                    "district",
                    "zone_id",
                    "zone_name",
                    "vulnerable_population",
                    "evacuation_priority",
                    "food_demand_packets",
                    "water_demand_liters",
                    "medicine_demand_kits",
                ]
            ],
            on=["scenario_id", "district"],
            how="left",
        )
    )

    merged["infrastructure_vulnerability"] = [
        infra_scores.get((str(r["scenario_id"]), str(r["district"])), 35.0)
        for _, r in merged.iterrows()
    ]
    merged["historical_high_risk_events"] = [
        int(hist_freq.get(str(r["district"]), 1)) for _, r in merged.iterrows()
    ]
    # True target for shelter demand regression (evacuees requiring shelter = 78% of vulnerable population)
    merged["observed_shelter_demand"] = np.round(merged["vulnerable_population"].astype(float) * 0.78).astype(int)
    return merged


def run_ml_evaluation() -> Dict[str, Any]:
    """
    Evaluate real Scikit-learn classification and regression models using K-Fold
    cross-validation on the Coastal Andhra Pradesh synthetic disaster dataset.
    """
    df = _build_ml_feature_frame()
    X = df[FEATURE_COLUMNS].astype(float).to_numpy()
    y_class = df["severity_level"].astype(str).to_numpy()
    y_shelter = df["observed_shelter_demand"].astype(float).to_numpy()
    y_response = df["estimated_response_time_min"].astype(float).to_numpy()

    # 1. Classification: Disaster Severity Level (RandomForestClassifier)
    labels = ["Low", "Moderate", "High", "Critical"]
    present_labels = [lbl for lbl in labels if lbl in set(y_class)]
    min_class_count = int(pd.Series(y_class).value_counts().min())
    n_splits_cls = max(2, min(4, min_class_count))

    clf = RandomForestClassifier(n_estimators=120, max_depth=6, random_state=77)
    skf = StratifiedKFold(n_splits=n_splits_cls, shuffle=True, random_state=77)
    y_class_pred = cross_val_predict(clf, X, y_class, cv=skf)
    clf.fit(X, y_class)

    acc = float(accuracy_score(y_class, y_class_pred))
    prec = float(precision_score(y_class, y_class_pred, average="weighted", zero_division=0))
    rec = float(recall_score(y_class, y_class_pred, average="weighted", zero_division=0))
    f1 = float(f1_score(y_class, y_class_pred, average="weighted", zero_division=0))
    cm = confusion_matrix(y_class, y_class_pred, labels=present_labels).tolist()

    per_class = []
    for idx, lbl in enumerate(present_labels):
        tp = cm[idx][idx]
        actual_total = sum(cm[idx])
        pred_total = sum(row[idx] for row in cm)
        c_prec = tp / pred_total if pred_total > 0 else 0.0
        c_rec = tp / actual_total if actual_total > 0 else 0.0
        c_f1 = (2 * c_prec * c_rec / (c_prec + c_rec)) if (c_prec + c_rec) > 0 else 0.0
        per_class.append(
            {
                "label": lbl,
                "support": int(actual_total),
                "precision": round(c_prec, 4),
                "recall": round(c_rec, 4),
                "f1_score": round(c_f1, 4),
            }
        )

    # 2. Regression A: Predicted Shelter Demand (RandomForestRegressor)
    kf = KFold(n_splits=4, shuffle=True, random_state=77)
    reg_shelter = RandomForestRegressor(n_estimators=120, max_depth=6, random_state=77)
    y_shelter_pred = cross_val_predict(reg_shelter, X, y_shelter, cv=kf)
    reg_shelter.fit(X, y_shelter)

    shelter_mae = float(mean_absolute_error(y_shelter, y_shelter_pred))
    shelter_rmse = float(root_mean_squared_error(y_shelter, y_shelter_pred))
    shelter_r2 = float(r2_score(y_shelter, y_shelter_pred))

    # 3. Regression B: Estimated Emergency Response Time (GradientBoostingRegressor)
    reg_response = GradientBoostingRegressor(n_estimators=90, max_depth=3, learning_rate=0.08, random_state=77)
    y_resp_pred = cross_val_predict(reg_response, X, y_response, cv=kf)
    reg_response.fit(X, y_response)

    resp_mae = float(mean_absolute_error(y_response, y_resp_pred))
    resp_rmse = float(root_mean_squared_error(y_response, y_resp_pred))
    resp_r2 = float(r2_score(y_response, y_resp_pred))

    feature_importances = [
        {
            "feature": col.replace("_", " ").title(),
            "classification_importance": round(float(clf.feature_importances_[i]) * 100.0, 2),
            "regression_importance": round(float(reg_shelter.feature_importances_[i]) * 100.0, 2),
        }
        for i, col in enumerate(FEATURE_COLUMNS)
    ]
    feature_importances.sort(key=lambda item: item["classification_importance"], reverse=True)

    residual_samples = [
        {
            "record": f"{row['scenario_id']}-{row['district'][:4]}",
            "district": str(row["district"]),
            "actual_shelter_demand": int(y_shelter[i]),
            "predicted_shelter_demand": int(round(float(y_shelter_pred[i]))),
            "actual_response_min": round(float(y_response[i]), 1),
            "predicted_response_min": round(float(y_resp_pred[i]), 1),
        }
        for i, (_, row) in enumerate(df.iterrows())
    ]

    return {
        "data_classification": "SYNTHETIC DEMONSTRATION DATA",
        "dataset_records_evaluated": int(len(df)),
        "validation_strategy": f"{n_splits_cls}-Fold Stratified CV (Classification) · 4-Fold CV (Regression)",
        "classification": {
            "model_name": "RandomForestClassifier (Scikit-learn)",
            "target": "District Disaster Severity Level (Low / Moderate / High / Critical)",
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1_score": round(f1, 4),
            "labels": present_labels,
            "confusion_matrix": cm,
            "per_class_metrics": per_class,
        },
        "regression_shelter_demand": {
            "model_name": "RandomForestRegressor (Scikit-learn)",
            "target": "Predicted Emergency Shelter Demand (Evacuees)",
            "mae": round(shelter_mae, 2),
            "rmse": round(shelter_rmse, 2),
            "r2": round(shelter_r2, 4),
            "unit": "persons",
        },
        "regression_response_time": {
            "model_name": "GradientBoostingRegressor (Scikit-learn)",
            "target": "Estimated Emergency Response Time (Minutes)",
            "mae": round(resp_mae, 2),
            "rmse": round(resp_rmse, 2),
            "r2": round(resp_r2, 4),
            "unit": "minutes",
        },
        "feature_importances": feature_importances,
        "residual_samples": residual_samples[:16],
    }


def get_disaster_intelligence(scenario_id: str = "SCN-CYC-01") -> Dict[str, Any]:
    """
    Return district & mandal-level disaster risk intelligence combining observed
    scenario metrics with out-of-fold Scikit-learn ML risk & shelter demand predictions.
    """
    df = _build_ml_feature_frame()
    X = df[FEATURE_COLUMNS].astype(float).to_numpy()
    y_class = df["severity_level"].astype(str).to_numpy()
    y_shelter = df["observed_shelter_demand"].astype(float).to_numpy()
    y_response = df["estimated_response_time_min"].astype(float).to_numpy()

    min_class_count = int(pd.Series(y_class).value_counts().min())
    skf = StratifiedKFold(n_splits=max(2, min(4, min_class_count)), shuffle=True, random_state=77)
    kf = KFold(n_splits=4, shuffle=True, random_state=77)

    clf = RandomForestClassifier(n_estimators=120, max_depth=6, random_state=77)
    pred_severity = cross_val_predict(clf, X, y_class, cv=skf)
    pred_proba = cross_val_predict(clf, X, y_class, cv=skf, method="predict_proba")
    clf.fit(X, y_class)
    class_order = list(clf.classes_)

    reg_shelter = RandomForestRegressor(n_estimators=120, max_depth=6, random_state=77)
    pred_shelter = cross_val_predict(reg_shelter, X, y_shelter, cv=kf)

    reg_resp = GradientBoostingRegressor(n_estimators=90, max_depth=3, learning_rate=0.08, random_state=77)
    pred_resp = cross_val_predict(reg_resp, X, y_response, cv=kf)

    df["ml_predicted_severity"] = pred_severity
    df["ml_prediction_confidence_pct"] = [
        round(float(np.max(row_p)) * 100.0, 1) for row_p in pred_proba
    ]
    df["ml_predicted_shelter_demand"] = np.maximum(0, np.round(pred_shelter)).astype(int)
    df["ml_predicted_response_min"] = np.round(pred_resp, 1)

    sub = df[df["scenario_id"] == scenario_id].sort_values(
        by="composite_severity_score", ascending=False
    )
    if sub.empty:
        raise ValueError(f"Scenario '{scenario_id}' not found.")

    # Disaster type distribution across the full 4-scenario dataset
    dtype_dist = (
        df.groupby("disaster_type", as_index=False)
        .agg(
            records=("district", "count"),
            avg_risk_score=("composite_severity_score", "mean"),
            total_exposed=("affected_population", "sum"),
        )
        .to_dict(orient="records")
    )
    for item in dtype_dist:
        item["avg_risk_score"] = round(float(item["avg_risk_score"]), 1)

    # Multi-event trend across all 4 scenarios
    historical_trend = (
        df.groupby(["scenario_id", "scenario_name", "disaster_type"], as_index=False, sort=False)
        .agg(
            avg_rainfall_mm=("rainfall_mm", "mean"),
            peak_flood_m=("flood_depth_m", "max"),
            total_affected=("affected_population", "sum"),
            avg_risk_score=("composite_severity_score", "mean"),
            critical_districts=("severity_level", lambda s: int((s == "Critical").sum())),
        )
        .to_dict(orient="records")
    )
    for item in historical_trend:
        item["avg_rainfall_mm"] = round(float(item["avg_rainfall_mm"]), 1)
        item["peak_flood_m"] = round(float(item["peak_flood_m"]), 2)
        item["avg_risk_score"] = round(float(item["avg_risk_score"]), 1)

    records: List[Dict[str, Any]] = []
    for _, r in sub.iterrows():
        records.append(
            {
                "zone_id": str(r["zone_id"]),
                "district": str(r["district"]),
                "mandal_zone": str(r["zone_name"]),
                "disaster_type": str(r["disaster_type"]),
                "observed_severity": str(r["severity_level"]),
                "ml_predicted_severity": str(r["ml_predicted_severity"]),
                "ml_confidence_pct": float(r["ml_prediction_confidence_pct"]),
                "risk_score": float(r["composite_severity_score"]),
                "rainfall_mm": float(r["rainfall_mm"]),
                "wind_speed_kmph": float(r["wind_speed_kmph"]),
                "river_water_level_m": float(r["flood_depth_m"]),
                "storm_surge_m": float(r["storm_surge_m"]),
                "barometric_pressure_hpa": float(r["barometric_pressure_hpa"]),
                "affected_population": int(r["affected_population"]),
                "vulnerable_population": int(r["vulnerable_population"]),
                "observed_shelter_demand": int(r["observed_shelter_demand"]),
                "ml_predicted_shelter_demand": int(r["ml_predicted_shelter_demand"]),
                "ml_predicted_response_min": float(r["ml_predicted_response_min"]),
                "historical_high_risk_events": int(r["historical_high_risk_events"]),
                "infrastructure_vulnerability": float(r["infrastructure_vulnerability"]),
                "evacuation_priority": str(r["evacuation_priority"]),
                "advisory_status": str(r["advisory_status"]),
            }
        )

    return {
        "scenario_id": scenario_id,
        "scenario_name": str(sub.iloc[0]["scenario_name"]),
        "disaster_type": str(sub.iloc[0]["disaster_type"]),
        "data_classification": "SYNTHETIC DEMONSTRATION DATA",
        "ml_methodology": {
            "classifier": "Scikit-learn RandomForestClassifier (out-of-fold stratified CV)",
            "regressor": "Scikit-learn RandomForestRegressor & GradientBoostingRegressor (4-fold CV)",
            "features_used": FEATURE_COLUMNS,
            "class_labels": class_order,
            "note": (
                "Predicted severity bands and shelter demand are generated out-of-fold by "
                "Scikit-learn models trained on synthetic Coastal Andhra Pradesh scenarios, "
                "strictly separated from observed synthetic baseline inputs."
            ),
        },
        "records": records,
        "disaster_type_distribution": dtype_dist,
        "historical_scenario_trends": historical_trend,
    }
