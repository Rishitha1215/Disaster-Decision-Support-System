"""
DSSAP — Disaster Decision Support System
Reproducible Synthetic Disaster Management Dataset Generator for Coastal Andhra Pradesh.

All generated records are explicitly labelled as SYNTHETIC DEMONSTRATION DATA
for quantum optimisation modelling and emergency operations simulation.
They do not represent official government or live meteorological records.
"""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

DATA_CLASSIFICATION = "SYNTHETIC DEMONSTRATION DATA"
RANDOM_SEED = 2026077

# Authentic geographic coordinates for Coastal Andhra Pradesh & inland logistics hubs
LOCATIONS: Dict[str, Tuple[float, float]] = {
    "Visakhapatnam": (17.6868, 83.2185),
    "Kakinada": (16.9891, 82.2475),
    "Machilipatnam": (16.1875, 81.1389),
    "Bapatla": (15.9044, 80.4675),
    "Ongole": (15.5057, 80.0499),
    "Nellore": (14.4426, 79.9865),
    "Srikakulam": (18.2949, 83.8938),
    "Amalapuram": (16.5775, 82.0031),
    "Rajahmundry": (17.0005, 81.8040),
    "Vijayawada": (16.5062, 80.6480),
    "Guntur": (16.3067, 80.4365),
    "Eluru": (16.7107, 81.0952),
    "Anakapalle": (17.6913, 83.0039),
    "Tenali": (16.2428, 80.6400),
    "Kavali": (14.9142, 79.9944),
}

COASTAL_DISTRICTS = [
    "Visakhapatnam",
    "Kakinada",
    "Machilipatnam",
    "Bapatla",
    "Ongole",
    "Nellore",
    "Srikakulam",
    "Amalapuram",
]

SCENARIO_PROFILES = [
    {
        "scenario_id": "SCN-CYC-01",
        "scenario_name": "Severe Cyclone Sim-Vayu (Central Coast Landfall)",
        "disaster_type": "Severe Cyclonic Storm & Coastal Flood",
        "epicenter": "Kakinada",
        "peak_rain_mm": 265.0,
        "peak_wind_kmph": 148.0,
        "peak_flood_m": 2.45,
        "affected_scale": 1.0,
    },
    {
        "scenario_id": "SCN-CYC-02",
        "scenario_name": "Very Severe Cyclone Sim-Sagar (North Coast Impact)",
        "disaster_type": "Very Severe Cyclonic Storm",
        "epicenter": "Visakhapatnam",
        "peak_rain_mm": 310.0,
        "peak_wind_kmph": 172.0,
        "peak_flood_m": 2.10,
        "affected_scale": 1.18,
    },
    {
        "scenario_id": "SCN-FLD-03",
        "scenario_name": "Krishna-Godavari Delta Flood Surge",
        "disaster_type": "Riverine & Delta Flash Flood",
        "epicenter": "Machilipatnam",
        "peak_rain_mm": 340.0,
        "peak_wind_kmph": 74.0,
        "peak_flood_m": 3.15,
        "affected_scale": 0.94,
    },
    {
        "scenario_id": "SCN-CYC-04",
        "scenario_name": "South Coastal Cyclone Sim-Neelam",
        "disaster_type": "Cyclonic Storm & Storm Surge",
        "epicenter": "Bapatla",
        "peak_rain_mm": 245.0,
        "peak_wind_kmph": 134.0,
        "peak_flood_m": 2.30,
        "affected_scale": 0.88,
    },
]

DISTRICT_BASE_POP = {
    "Visakhapatnam": 54000,
    "Kakinada": 48500,
    "Machilipatnam": 41200,
    "Bapatla": 36800,
    "Ongole": 31500,
    "Nellore": 44600,
    "Srikakulam": 34200,
    "Amalapuram": 38900,
}

DISTRICT_ZONES = {
    "Visakhapatnam": ("Bheemunipatnam Coastal Belt", 17.8902, 83.4522),
    "Kakinada": ("Uppada-Kakinada Port Lowlands", 17.0785, 82.3274),
    "Machilipatnam": ("Manginapudi-Bandar Delta Ward", 16.2248, 81.2194),
    "Bapatla": ("Suryalanka-Nizampatnam Littoral", 15.8405, 80.5063),
    "Ongole": ("Kothapatnam-Vodarevu Coast", 15.4480, 80.1564),
    "Nellore": ("Krishnapatnam-Mypadu Shoreline", 14.2892, 80.1235),
    "Srikakulam": ("Kalingapatnam-Vamsadhara Basin", 18.3422, 84.1245),
    "Amalapuram": ("Konaseema-Yanam Tidal Flats", 16.6425, 82.2128),
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def classify_severity(rainfall_mm: float, wind_kmph: float, flood_m: float) -> str:
    score = (rainfall_mm / 320.0) * 0.35 + (wind_kmph / 170.0) * 0.30 + (flood_m / 3.0) * 0.35
    if score >= 0.72:
        return "Critical"
    if score >= 0.50:
        return "High"
    if score >= 0.30:
        return "Moderate"
    return "Low"


def generate_disaster_scenarios(rng: np.random.Generator) -> pd.DataFrame:
    rows = []
    for profile in SCENARIO_PROFILES:
        epi_lat, epi_lon = LOCATIONS[profile["epicenter"]]
        for district in COASTAL_DISTRICTS:
            lat, lon = LOCATIONS[district]
            dist = haversine_km(epi_lat, epi_lon, lat, lon)
            attenuation = max(0.24, math.exp(-dist / 245.0))

            rainfall = round(
                float(np.clip(profile["peak_rain_mm"] * attenuation * rng.uniform(0.88, 1.12), 42.5, 395.0)),
                1,
            )
            wind = round(
                float(np.clip(profile["peak_wind_kmph"] * attenuation * rng.uniform(0.86, 1.10), 28.0, 188.0)),
                1,
            )
            flood = round(
                float(np.clip(profile["peak_flood_m"] * attenuation * rng.uniform(0.82, 1.16), 0.25, 3.65)),
                2,
            )
            affected_pop = int(
                round(DISTRICT_BASE_POP[district] * profile["affected_scale"] * attenuation * rng.uniform(0.85, 1.15))
            )
            severity = classify_severity(rainfall, wind, flood)
            response_time = round(
                float(24.0 + flood * 22.5 + (wind / 18.0) + rng.uniform(4.0, 18.0)),
                1,
            )
            rows.append(
                {
                    "scenario_id": profile["scenario_id"],
                    "scenario_name": profile["scenario_name"],
                    "district": district,
                    "latitude": lat,
                    "longitude": lon,
                    "disaster_type": profile["disaster_type"],
                    "rainfall_mm": rainfall,
                    "wind_speed_kmph": wind,
                    "flood_depth_m": flood,
                    "affected_population": affected_pop,
                    "severity_level": severity,
                    "estimated_response_time_min": response_time,
                    "data_classification": DATA_CLASSIFICATION,
                }
            )
    df = pd.DataFrame(rows)
    # Introduce 2 realistic missing values to demonstrate backend imputation & validation
    df.loc[5, "estimated_response_time_min"] = np.nan
    df.loc[19, "rainfall_mm"] = np.nan
    return df


def generate_resource_inventory(rng: np.random.Generator) -> pd.DataFrame:
    depots = [
        ("Vijayawada Central Depot", "Vijayawada"),
        ("Visakhapatnam Regional Hub", "Visakhapatnam"),
        ("Rajahmundry NDRF Staging", "Rajahmundry"),
        ("Guntur State Warehouse", "Guntur"),
        ("Eluru Logistics Base", "Eluru"),
        ("Nellore South Command", "Nellore"),
    ]
    resource_specs = [
        ("Food Packets", "packets", (18000, 36000), (4500, 9000), (4.0, 10.0), 42.5),
        ("Drinking Water", "liters", (45000, 92000), (12000, 24000), (3.5, 8.5), 14.0),
        ("Medical Kits", "kits", (2200, 5600), (650, 1400), (6.0, 14.0), 185.0),
        ("Ambulances", "units", (10, 24), (8, 16), (2.0, 6.0), 1450.0),
        ("Rescue Teams", "teams", (6, 16), (4, 10), (4.0, 12.0), 3200.0),
        ("Water Pumps", "units", (14, 34), (6, 15), (5.0, 14.0), 980.0),
    ]
    rows = []
    idx = 1
    for depot_name, city in depots:
        lat, lon = LOCATIONS[city]
        for r_type, unit, qty_range, cap_range, rep_range, unit_cost in resource_specs:
            qty = int(rng.integers(qty_range[0], qty_range[1] + 1))
            cap = int(rng.integers(cap_range[0], cap_range[1] + 1))
            rep_hours = round(float(rng.uniform(rep_range[0], rep_range[1])), 1)
            status_roll = rng.random()
            if status_roll < 0.84:
                status = "Operational"
            elif status_roll < 0.94:
                status = "Limited"
            else:
                status = "Maintenance"
                qty = int(qty * 0.45)

            rows.append(
                {
                    "resource_id": f"RES-{idx:03d}",
                    "resource_type": r_type,
                    "available_quantity": qty,
                    "unit": unit,
                    "storage_location": depot_name,
                    "depot_city": city,
                    "latitude": lat,
                    "longitude": lon,
                    "transportation_capacity": cap,
                    "operational_status": status,
                    "replenishment_time_hours": rep_hours,
                    "unit_transport_cost_inr": round(unit_cost * float(rng.uniform(0.92, 1.08)), 2),
                    "data_classification": DATA_CLASSIFICATION,
                }
            )
            idx += 1

    df = pd.DataFrame(rows)
    # Deliberate missing value for validation pipeline testing
    df.loc[11, "replenishment_time_hours"] = np.nan
    return df


def generate_affected_population(scenarios_df: pd.DataFrame, rng: np.random.Generator) -> pd.DataFrame:
    rows = []
    idx = 1
    for _, row in scenarios_df.iterrows():
        district = row["district"]
        zone_name, z_lat, z_lon = DISTRICT_ZONES[district]
        pop = int(row["affected_population"])
        vulnerable = int(round(pop * float(rng.uniform(0.24, 0.36))))
        sev = row["severity_level"]
        prio_map = {"Critical": "Immediate", "High": "High", "Moderate": "Moderate", "Low": "Monitor"}

        # Realistic demand formulas proportional to affected population & flood depth
        flood_factor = 1.0 + float(row["flood_depth_m"]) * 0.25
        rows.append(
            {
                "zone_id": f"ZN-{idx:03d}",
                "scenario_id": row["scenario_id"],
                "district": district,
                "zone_name": zone_name,
                "latitude": z_lat,
                "longitude": z_lon,
                "affected_population": pop,
                "vulnerable_population": vulnerable,
                "evacuation_priority": prio_map[sev],
                "food_demand_packets": int(round(pop * 2.2)),
                "water_demand_liters": int(round(pop * 4.5)),
                "medicine_demand_kits": int(round(pop * 0.28 * flood_factor)),
                "ambulance_demand": max(2, int(round((vulnerable / 1350.0) * flood_factor))),
                "rescue_team_demand": max(1, int(round((pop / 6200.0) * flood_factor))),
                "water_pump_demand": max(2, int(round(float(row["flood_depth_m"]) * 7.5 + rng.uniform(1, 4)))),
                "data_classification": DATA_CLASSIFICATION,
            }
        )
        idx += 1
    return pd.DataFrame(rows)


def generate_shelter_capacity(rng: np.random.Generator) -> pd.DataFrame:
    shelters_spec = [
        ("SHL-001", "Visakhapatnam AU Engineering Relief Hall", "Visakhapatnam", 17.7312, 83.3189, 14500, 8.4),
        ("SHL-002", "Anakapalle High-Ground Cyclone Shelter", "Visakhapatnam", 17.6913, 83.0039, 12000, 21.6),
        ("SHL-003", "Gajuwaka Municipal Multi-Purpose Shelter", "Visakhapatnam", 17.6905, 83.2095, 9800, 11.2),
        ("SHL-004", "Kakinada JNTU Elevated Campus Shelter", "Kakinada", 16.9781, 82.2410, 15200, 6.8),
        ("SHL-005", "Samalkot Inland Cyclone Complex", "Kakinada", 17.0531, 82.1695, 13400, 14.5),
        ("SHL-006", "Rajahmundry Godavari High-Bank Shelter", "Kakinada", 17.0005, 81.8040, 18500, 47.2),
        ("SHL-007", "Machilipatnam Collectorate Relief Block", "Machilipatnam", 16.1782, 81.1320, 11200, 5.4),
        ("SHL-008", "Gudivada Elevated Community Shelter", "Machilipatnam", 16.4345, 80.9931, 14800, 31.8),
        ("SHL-009", "Vijayawada Indira Gandhi Stadium Hub", "Machilipatnam", 16.5028, 80.6410, 22000, 62.5),
        ("SHL-010", "Bapatla Agricultural College Shelter", "Bapatla", 15.9085, 80.4612, 12600, 4.9),
        ("SHL-011", "Chirala Inland Polytechnic Shelter", "Bapatla", 15.8246, 80.3522, 11800, 15.7),
        ("SHL-012", "Tenali Municipal Elevated Relief Centre", "Bapatla", 16.2428, 80.6400, 15600, 38.4),
        ("SHL-013", "Ongole Collectorate Disaster Shelter", "Ongole", 15.5124, 80.0442, 11500, 7.2),
        ("SHL-014", "Addanki Upland Cyclone Shelter", "Ongole", 15.8110, 79.9742, 9600, 35.1),
        ("SHL-015", "Kavali Highway Emergency Relief Camp", "Ongole", 14.9142, 79.9944, 10400, 58.6),
        ("SHL-016", "Nellore VSU Campus Cyclone Hub", "Nellore", 14.4492, 79.9718, 16400, 9.5),
        ("SHL-017", "Gudur Inland Rail-Side Relief Centre", "Nellore", 14.1463, 79.8504, 12800, 34.2),
        ("SHL-018", "Atmakur Upland Evacuation Complex", "Nellore", 14.6184, 79.6203, 10200, 42.8),
        ("SHL-019", "Srikakulam Ambedkar Auditorium Shelter", "Srikakulam", 18.2995, 83.8891, 11800, 8.1),
        ("SHL-020", "Tekkali Inland Ridge Relief Complex", "Srikakulam", 18.6052, 84.2341, 10500, 39.4),
        ("SHL-021", "Narasannapeta Highway Relief Hall", "Srikakulam", 18.4148, 84.0437, 9400, 22.3),
        ("SHL-022", "Amalapuram KIMS Campus Relief Block", "Amalapuram", 16.5835, 82.0085, 11400, 6.2),
        ("SHL-023", "Ravulapalem Inland Cyclone Centre", "Amalapuram", 16.7591, 81.8414, 13900, 26.5),
        ("SHL-024", "Eluru CRR College Regional Shelter", "Amalapuram", 16.7107, 81.0952, 16200, 84.0),
    ]

    rows = []
    for sid, name, dist, lat, lon, total_cap, dist_km in shelters_spec:
        occ_ratio = float(rng.uniform(0.14, 0.44))
        occupied = int(round(total_cap * occ_ratio))
        available = total_cap - occupied
        safety_rating = round(float(np.clip(7.2 + (dist_km / 45.0) * 1.4 + rng.uniform(-0.6, 1.1), 6.2, 9.8)), 2)

        if dist_km < 7.0 and rng.random() < 0.35:
            access = "Restricted"
        elif rng.random() < 0.08:
            access = "Damaged"
        else:
            access = "Operational"

        rows.append(
            {
                "shelter_id": sid,
                "shelter_name": name,
                "district": dist,
                "latitude": lat,
                "longitude": lon,
                "total_capacity": total_cap,
                "occupied_capacity": occupied,
                "available_capacity": available,
                "distance_from_affected_area_km": dist_km,
                "safety_rating": safety_rating,
                "accessibility_status": access,
                "power_backup": "Yes" if safety_rating >= 7.4 else "Partial",
                "medical_aid_available": "Yes" if total_cap >= 11000 else "First-Aid",
                "data_classification": DATA_CLASSIFICATION,
            }
        )
    return pd.DataFrame(rows)


ROAD_EDGES = [
    ("Srikakulam", "Visakhapatnam", 104.5, "NH-16 Coastal Corridor"),
    ("Visakhapatnam", "Anakapalle", 34.2, "NH-16 West Bypass"),
    ("Anakapalle", "Kakinada", 122.8, "NH-16 / SH-39 Link"),
    ("Visakhapatnam", "Kakinada", 156.4, "Coastal Beach Road"),
    ("Kakinada", "Rajahmundry", 64.5, "NH-216A Inland Link"),
    ("Kakinada", "Amalapuram", 58.2, "NH-216 Delta Highway"),
    ("Amalapuram", "Rajahmundry", 62.4, "SH-102 Konaseema Bridge"),
    ("Rajahmundry", "Eluru", 88.6, "NH-16 Inland Arterial"),
    ("Eluru", "Vijayawada", 59.4, "NH-16 Trunk Highway"),
    ("Amalapuram", "Machilipatnam", 118.5, "NH-216 Coastal Strip"),
    ("Machilipatnam", "Eluru", 74.2, "SH-44 Inland Connector"),
    ("Machilipatnam", "Vijayawada", 69.8, "NH-65 Evacuation Arterial"),
    ("Vijayawada", "Guntur", 34.6, "NH-16 Capital Expressway"),
    ("Vijayawada", "Tenali", 36.2, "SH-48 Krishna Embankment"),
    ("Tenali", "Guntur", 27.4, "SH-2 Inland Link"),
    ("Machilipatnam", "Bapatla", 96.4, "NH-216 Repalle Coastal Rd"),
    ("Bapatla", "Tenali", 44.8, "SH-48 North Inland"),
    ("Bapatla", "Guntur", 52.6, "SH-48 / NH-16 Link"),
    ("Bapatla", "Ongole", 73.5, "NH-216 South Coastal"),
    ("Guntur", "Ongole", 108.4, "NH-16 Inland Expressway"),
    ("Ongole", "Kavali", 69.2, "NH-16 South Corridor"),
    ("Kavali", "Nellore", 56.8, "NH-16 Nellore Approach"),
    ("Ongole", "Nellore", 124.5, "Coastal State Highway"),
    ("Eluru", "Guntur", 91.2, "Inner Ring Bypass"),
]


def generate_road_network(scenarios_df: pd.DataFrame, rng: np.random.Generator) -> pd.DataFrame:
    rows = []
    scen_lookup = scenarios_df.set_index(["scenario_id", "district"])
    for profile in SCENARIO_PROFILES:
        sid = profile["scenario_id"]
        for idx, (u, v, dist_km, corridor_label) in enumerate(ROAD_EDGES, start=1):
            u_lat, u_lon = LOCATIONS[u]
            v_lat, v_lon = LOCATIONS[v]

            # Determine flood depth based on endpoint district flood exposure
            flood_vals = []
            for node in (u, v):
                if (sid, node) in scen_lookup.index:
                    flood_vals.append(float(scen_lookup.loc[(sid, node), "flood_depth_m"]))
                else:
                    flood_vals.append(0.18)

            is_coastal = "Coastal" in corridor_label or "Beach" in corridor_label or "Delta" in corridor_label
            base_flood = max(flood_vals) * (0.85 if is_coastal else 0.32)
            road_flood = round(float(np.clip(base_flood * rng.uniform(0.70, 1.15), 0.0, 2.85)), 2)

            if road_flood >= 1.45:
                condition = "Blocked"
                access = "Blocked"
                bridge = "Submerged"
                speed_kmph = 8.0
            elif road_flood >= 0.70:
                condition = "Damaged"
                access = "Heavy Vehicles Only"
                bridge = "Caution"
                speed_kmph = 24.0
            elif road_flood >= 0.30:
                condition = "Waterlogged"
                access = "Restricted"
                bridge = "Operational"
                speed_kmph = 38.0
            else:
                condition = "Operational"
                access = "All Vehicles"
                bridge = "Operational"
                speed_kmph = 58.0

            travel_min = round((dist_km / speed_kmph) * 60.0 * float(rng.uniform(0.94, 1.08)), 1)

            rows.append(
                {
                    "road_id": f"RD-{sid[-2:]}-{idx:02d}",
                    "scenario_id": sid,
                    "corridor_name": corridor_label,
                    "start_location": u,
                    "end_location": v,
                    "start_lat": u_lat,
                    "start_lon": u_lon,
                    "end_lat": v_lat,
                    "end_lon": v_lon,
                    "distance_km": dist_km,
                    "road_condition": condition,
                    "flood_depth_m": road_flood,
                    "estimated_travel_time_min": travel_min,
                    "vehicle_accessibility": access,
                    "bridge_status": bridge,
                    "data_classification": DATA_CLASSIFICATION,
                }
            )
    return pd.DataFrame(rows)


def generate_evacuation_routes(road_df: pd.DataFrame) -> pd.DataFrame:
    """Build candidate multi-hop evacuation corridors from coastal districts to inland hubs."""
    candidate_paths = [
        ("Visakhapatnam", "Rajahmundry", ["Visakhapatnam", "Anakapalle", "Kakinada", "Rajahmundry"]),
        ("Visakhapatnam", "Anakapalle", ["Visakhapatnam", "Anakapalle"]),
        ("Kakinada", "Rajahmundry", ["Kakinada", "Rajahmundry"]),
        ("Kakinada", "Eluru", ["Kakinada", "Rajahmundry", "Eluru"]),
        ("Amalapuram", "Rajahmundry", ["Amalapuram", "Rajahmundry"]),
        ("Amalapuram", "Vijayawada", ["Amalapuram", "Rajahmundry", "Eluru", "Vijayawada"]),
        ("Machilipatnam", "Vijayawada", ["Machilipatnam", "Vijayawada"]),
        ("Machilipatnam", "Eluru", ["Machilipatnam", "Eluru"]),
        ("Bapatla", "Guntur", ["Bapatla", "Guntur"]),
        ("Bapatla", "Tenali", ["Bapatla", "Tenali"]),
        ("Bapatla", "Vijayawada", ["Bapatla", "Tenali", "Vijayawada"]),
        ("Ongole", "Guntur", ["Ongole", "Guntur"]),
        ("Nellore", "Guntur", ["Nellore", "Kavali", "Ongole", "Guntur"]),
        ("Srikakulam", "Anakapalle", ["Srikakulam", "Visakhapatnam", "Anakapalle"]),
    ]

    rows = []
    for profile in SCENARIO_PROFILES:
        sid = profile["scenario_id"]
        sub = road_df[road_df["scenario_id"] == sid]
        edge_map: Dict[Tuple[str, str], pd.Series] = {}
        for _, r in sub.iterrows():
            edge_map[(r["start_location"], r["end_location"])] = r
            edge_map[(r["end_location"], r["start_location"])] = r

        for idx, (orig, dest, hops) in enumerate(candidate_paths, start=1):
            total_dist = 0.0
            total_time = 0.0
            max_flood = 0.0
            damage_scores = []
            blocked = False

            for a, b in zip(hops[:-1], hops[1:]):
                e = edge_map[(a, b)]
                total_dist += float(e["distance_km"])
                total_time += float(e["estimated_travel_time_min"])
                max_flood = max(max_flood, float(e["flood_depth_m"]))
                cond = str(e["road_condition"])
                if cond == "Blocked":
                    blocked = True
                    damage_scores.append(1.0)
                elif cond == "Damaged":
                    damage_scores.append(0.68)
                elif cond == "Waterlogged":
                    damage_scores.append(0.35)
                else:
                    damage_scores.append(0.10)

            avg_damage = round(float(np.mean(damage_scores)), 3)
            risk_score = round(
                float(
                    np.clip(
                        (max_flood / 2.6) * 45.0
                        + avg_damage * 35.0
                        + (total_time / 240.0) * 20.0,
                        4.0,
                        99.5,
                    )
                ),
                2,
            )

            if blocked:
                access = "Blocked"
                veh = "Amphibious / NDRF Boat Only"
                cap_hr = 120
            elif avg_damage >= 0.50:
                access = "Restricted"
                veh = "High-Clearance Rescue Trucks"
                cap_hr = 680
            else:
                access = "Operational"
                veh = "Evacuation Buses & Ambulances"
                cap_hr = 1850

            rows.append(
                {
                    "route_id": f"EVR-{sid[-2:]}-{idx:02d}",
                    "scenario_id": sid,
                    "origin_district": orig,
                    "destination_hub": dest,
                    "via_nodes": " -> ".join(hops),
                    "total_distance_km": round(total_dist, 1),
                    "estimated_travel_time_min": round(total_time, 1),
                    "max_flood_depth_m": round(max_flood, 2),
                    "road_damage_index": avg_damage,
                    "route_risk_score": risk_score,
                    "accessibility_status": access,
                    "recommended_vehicle_type": veh,
                    "corridor_capacity_per_hr": cap_hr,
                    "data_classification": DATA_CLASSIFICATION,
                }
            )
    return pd.DataFrame(rows)


def generate_weather_conditions(scenarios_df: pd.DataFrame, rng: np.random.Generator) -> pd.DataFrame:
    rows = []
    idx = 1
    for _, row in scenarios_df.iterrows():
        wind = float(row["wind_speed_kmph"])
        rain_24h = float(row["rainfall_mm"]) if pd.notna(row["rainfall_mm"]) else 145.0
        rain_hr = round(rain_24h / 8.5, 2)
        pressure = round(float(np.clip(1008.0 - (wind / 4.2) + rng.uniform(-2.5, 2.5), 948.0, 1009.0)), 1)
        surge = round(float(np.clip(float(row["flood_depth_m"]) * 0.78 + rng.uniform(-0.15, 0.25), 0.15, 3.4)), 2)
        visibility = round(float(np.clip(9.5 - (rain_hr / 6.5) - (wind / 48.0), 0.4, 9.2)), 2)
        humidity = round(float(np.clip(76.0 + (rain_hr * 0.65) + rng.uniform(-3.0, 4.0), 68.0, 99.0)), 1)

        sev = row["severity_level"]
        advisory_map = {
            "Critical": "Red Warning (Simulated)",
            "High": "Orange Alert (Simulated)",
            "Moderate": "Yellow Watch (Simulated)",
            "Low": "Green Advisory (Simulated)",
        }

        rows.append(
            {
                "weather_id": f"WTH-{idx:03d}",
                "scenario_id": row["scenario_id"],
                "district": row["district"],
                "observation_window": "T+06h Landfall Forecast",
                "rainfall_mm_hr": rain_hr,
                "wind_speed_kmph": wind,
                "barometric_pressure_hpa": pressure,
                "storm_surge_m": surge,
                "visibility_km": visibility,
                "humidity_pct": humidity,
                "advisory_status": advisory_map[sev],
                "data_classification": DATA_CLASSIFICATION,
            }
        )
        idx += 1

    df = pd.DataFrame(rows)
    df.loc[8, "visibility_km"] = np.nan
    return df


def generate_all_datasets(output_dir: str | Path = "data") -> Dict[str, int]:
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(RANDOM_SEED)

    scenarios_df = generate_disaster_scenarios(rng)
    resources_df = generate_resource_inventory(rng)
    population_df = generate_affected_population(scenarios_df, rng)
    shelters_df = generate_shelter_capacity(rng)
    roads_df = generate_road_network(scenarios_df, rng)
    routes_df = generate_evacuation_routes(roads_df)
    weather_df = generate_weather_conditions(scenarios_df, rng)

    datasets = {
        "disaster_scenarios.csv": scenarios_df,
        "resource_inventory.csv": resources_df,
        "affected_population.csv": population_df,
        "shelter_capacity.csv": shelters_df,
        "road_network.csv": roads_df,
        "evacuation_routes.csv": routes_df,
        "weather_conditions.csv": weather_df,
    }

    counts: Dict[str, int] = {}
    for filename, df in datasets.items():
        path = out / filename
        df.to_csv(path, index=False)
        counts[filename] = len(df)

    return counts


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    data_dir = project_root / "data"
    summary = generate_all_datasets(data_dir)
    print("DSSAP — Disaster Decision Support System | Synthetic Datasets Generated Successfully:")
    for fname, count in summary.items():
        print(f"  - {fname}: {count} records ({DATA_CLASSIFICATION})")
