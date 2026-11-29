export type NavPageId =
  | 'landing'
  | 'dashboard'
  | 'intelligence'
  | 'quantum'
  | 'evacuation'
  | 'shelters'
  | 'resources'
  | 'datasets'
  | 'evaluation'
  | 'about';

export interface ScenarioSummary {
  scenario_id: string;
  scenario_name: string;
  disaster_type: string;
  districts_affected: number;
  total_affected_population: number;
  peak_rainfall_mm: number;
  peak_wind_speed_kmph: number;
  peak_flood_depth_m: number;
  critical_districts: number;
  high_risk_districts: number;
  avg_severity_score: number;
  data_classification: string;
}

export interface DistrictOverview {
  district: string;
  latitude: number;
  longitude: number;
  rainfall_mm: number;
  wind_speed_kmph: number;
  flood_depth_m: number;
  affected_population: number;
  severity_level: 'Critical' | 'High' | 'Moderate' | 'Low' | string;
  composite_severity_score: number;
  estimated_response_time_min: number;
}

export interface ResourceTotal {
  resource_type: string;
  unit: string;
  available_quantity: number;
  estimated_demand: number;
  operational_depots: number;
  total_depots: number;
  supply_ratio_pct: number;
}

export interface OperationalAlert {
  id: string;
  severity: 'Critical' | 'Warning' | string;
  category: string;
  location: string;
  message: string;
}

export interface DepotMarker {
  storage_location: string;
  depot_city: string;
  latitude: number;
  longitude: number;
  resource_lines: number;
  operational_lines: number;
}

export interface ShelterMarker {
  shelter_id: string;
  shelter_name: string;
  district: string;
  latitude: number;
  longitude: number;
  total_capacity: number;
  available_capacity: number;
  safety_rating: number;
  accessibility_status: string;
}

export interface RoadSegment {
  road_id: string;
  corridor_name: string;
  start_location: string;
  end_location: string;
  start_coords: [number, number];
  end_coords: [number, number];
  distance_km: number;
  road_condition: 'Operational' | 'Waterlogged' | 'Damaged' | 'Blocked' | string;
  flood_depth_m: number;
  estimated_travel_time_min: number;
  vehicle_accessibility?: string;
  bridge_status?: string;
}

export interface RecommendedRoute {
  route_id: string;
  district: string;
  severity_level: string;
  affected_population: number;
  origin: string;
  destination_hub: string;
  via_nodes: string;
  path_nodes: string[];
  coordinates: [number, number][];
  total_distance_km: number;
  estimated_travel_time_min: number;
  max_flood_depth_m: number;
  avg_damage_index: number;
  route_risk_score: number;
  blocked_edge_count: number;
  safety_status: string;
}

export interface OverviewResponse {
  scenario: {
    scenario_id: string;
    scenario_name: string;
    disaster_type: string;
    data_classification: string;
  };
  kpis: {
    total_affected_population: number;
    total_vulnerable_population: number;
    critical_districts_count: number;
    total_districts_monitored: number;
    active_shelters_count: number;
    total_shelters_count: number;
    available_shelter_capacity: number;
    total_shelter_capacity: number;
    blocked_roads_count: number;
    damaged_roads_count: number;
    total_resource_depots: number;
    avg_response_time_min: number;
  };
  districts: DistrictOverview[];
  resource_totals: ResourceTotal[];
  alerts: OperationalAlert[];
  optimization_status: {
    resources: { completed: boolean; computed_at_utc: string | null; qaoa_coverage_pct: number | null };
    shelters: { completed: boolean; computed_at_utc: string | null; qaoa_overflow: number | null };
    evacuation: { completed: boolean; computed_at_utc: string | null; qaoa_avg_risk: number | null };
  };
  map_data: {
    depots: DepotMarker[];
    shelters: ShelterMarker[];
    roads: RoadSegment[];
    recommended_routes: RecommendedRoute[];
  };
  data_quality: {
    total_imputed_values: number;
    validated_datasets: number;
  };
}

export interface MonitoringDistrict extends DistrictOverview {
  scenario_id: string;
  scenario_name: string;
  disaster_type: string;
  zone_name: string;
  vulnerable_population: number;
  evacuation_priority: string;
  rainfall_mm_hr: number;
  barometric_pressure_hpa: number;
  storm_surge_m: number;
  visibility_km: number;
  humidity_pct: number;
  advisory_status: string;
  computed_risk_band: string;
}

export interface MonitoringResponse {
  scenario_id: string;
  scenario_name: string;
  disaster_type: string;
  data_classification: string;
  districts: MonitoringDistrict[];
  summary: {
    max_rainfall_mm: number;
    max_wind_speed_kmph: number;
    max_flood_depth_m: number;
    min_pressure_hpa: number;
    total_affected_population: number;
    total_vulnerable_population: number;
  };
  data_quality_report: Record<
    string,
    {
      missing_values_before: number;
      missing_values_after: number;
      imputed_columns: Record<string, number>;
      row_count: number;
    }
  >;
}

export interface CircuitTelemetry {
  problem_name: string;
  num_qubits: number;
  p_layers: number;
  circuit_depth: number;
  gate_counts: Record<string, number>;
  best_energy: number;
  exact_ground_energy: number;
  approximation_ratio: number;
  best_bitstring: string;
  optimal_gammas: number[];
  optimal_betas: number[];
  convergence_trace: { iteration: number; expected_energy: number; ground_energy: number }[];
  top_sampled_states: { bitstring: string; counts: number; probability: number; energy: number }[];
  execution_time_ms: number;
}

export interface ResourceOptimizationResponse {
  module: string;
  scenario_id: string;
  scenario_name: string;
  algorithm: string;
  p_layers: number;
  shots: number;
  data_classification: string;
  summary_metrics: {
    resource_types_optimized: number;
    total_qaoa_subproblems: number;
    avg_demand_coverage_qaoa_pct: number;
    avg_demand_coverage_classical_pct: number;
    avg_resource_utilization_qaoa_pct: number;
    avg_resource_utilization_classical_pct: number;
    total_qaoa_energy: number;
    total_exact_ground_energy: number;
    total_classical_energy: number;
    qaoa_constraint_violations: number;
    classical_constraint_violations: number;
    avg_approximation_ratio: number;
    qaoa_execution_time_ms: number;
    classical_execution_time_ms: number;
  };
  by_resource: {
    resource_type: string;
    unit: string;
    total_available_supply: number;
    total_demand: number;
    qaoa_allocated_total: number;
    qaoa_shortage_total: number;
    qaoa_utilization_pct: number;
    qaoa_coverage_pct: number;
    classical_allocated_total: number;
    classical_shortage_total: number;
    classical_coverage_pct: number;
    qaoa_avg_delivery_min: number;
    classical_avg_delivery_min: number;
    qaoa_energy: number;
    classical_energy: number;
    qaoa_violations: number;
    classical_violations: number;
  }[];
  allocations: {
    district: string;
    severity_level: string;
    resource_type: string;
    unit: string;
    resource_id: string;
    storage_location: string;
    depot_city: string;
    distance_km: number;
    demand_quantity: number;
    allocated_quantity: number;
    estimated_delivery_min: number;
    transport_cost_inr: number;
    operational_status: string;
  }[];
  district_shortages: {
    district: string;
    severity_level: string;
    resource_type: string;
    unit: string;
    demand: number;
    qaoa_allocated: number;
    qaoa_shortage: number;
    coverage_pct: number;
    classical_allocated: number;
    classical_shortage: number;
  }[];
  representative_circuit: CircuitTelemetry | null;
}

export interface ShelterOptimizationResponse {
  module: string;
  scenario_id: string;
  scenario_name: string;
  algorithm: string;
  p_layers: number;
  shots: number;
  data_classification: string;
  summary_metrics: {
    zones_assigned: number;
    total_evacuees_targeted: number;
    qaoa_sheltered_safely: number;
    qaoa_overflow_population: number;
    classical_overflow_population: number;
    qaoa_avg_safety_rating: number;
    classical_avg_safety_rating: number;
    qaoa_avg_distance_km: number;
    classical_avg_distance_km: number;
    qaoa_energy: number;
    exact_ground_energy: number;
    classical_energy: number;
    qaoa_constraint_violations: number;
    classical_constraint_violations: number;
    avg_approximation_ratio: number;
    qaoa_execution_time_ms: number;
    classical_execution_time_ms: number;
    overcrowding_alerts_count: number;
  };
  assignments: {
    zone_id: string;
    zone_name: string;
    district: string;
    severity_level: string;
    evacuees_needed: number;
    assigned_shelter_id: string;
    assigned_shelter_name: string;
    shelter_district: string;
    distance_km: number;
    safety_rating: number;
    accessibility_status: string;
    capacity_before: number;
    assigned_within_capacity: number;
    overflow_population: number;
    overcrowding_warning: boolean;
  }[];
  shelters: {
    shelter_id: string;
    shelter_name: string;
    district: string;
    latitude: number;
    longitude: number;
    total_capacity: number;
    initial_occupied: number;
    newly_assigned: number;
    projected_occupied: number;
    remaining_capacity: number;
    utilization_pct: number;
    safety_rating: number;
    accessibility_status: string;
    overcrowding_warning: boolean;
    power_backup: string;
    medical_aid_available: string;
  }[];
  representative_circuit: CircuitTelemetry | null;
}

export interface EvacuationOptimizationResponse {
  module: string;
  scenario_id: string;
  scenario_name: string;
  algorithm: string;
  p_layers: number;
  shots: number;
  data_classification: string;
  summary_metrics: {
    corridors_optimized: number;
    total_road_segments: number;
    blocked_roads_count: number;
    damaged_or_waterlogged_count: number;
    qaoa_avg_risk_score: number;
    classical_avg_risk_score: number;
    qaoa_avg_travel_time_min: number;
    classical_avg_travel_time_min: number;
    qaoa_blocked_exposures: number;
    classical_blocked_exposures: number;
    qaoa_energy: number;
    exact_ground_energy: number;
    classical_energy: number;
    qaoa_constraint_violations: number;
    classical_constraint_violations: number;
    approximation_ratio: number;
    qaoa_execution_time_ms: number;
    classical_execution_time_ms: number;
  };
  recommended_routes: RecommendedRoute[];
  road_segments: RoadSegment[];
  representative_circuit: CircuitTelemetry;
}

export interface AnalyticsResponse {
  scenario_id: string;
  scenario_name: string;
  qiskit_version: string;
  simulator_backend: string;
  data_classification: string;
  comparison: {
    module: string;
    qubits_per_circuit: number;
    qaoa_objective_energy: number;
    classical_objective_energy: number;
    exact_ground_energy: number;
    qaoa_violations: number;
    classical_violations: number;
    qaoa_utilization_pct: number;
    classical_utilization_pct: number;
    approximation_ratio: number;
    qaoa_execution_ms: number;
    classical_execution_ms: number;
  }[];
  aggregates: {
    total_qaoa_violations: number;
    total_classical_violations: number;
    avg_approximation_ratio: number;
    total_qaoa_execution_ms: number;
    total_classical_execution_ms: number;
    resource_coverage_gain_pct: number;
    evacuation_risk_reduction_pts: number;
    shelter_overflow_reduction: number;
  };
  circuits: {
    resources: CircuitTelemetry;
    shelters: CircuitTelemetry;
    evacuation: CircuitTelemetry;
  };
}

export interface DatasetSummaryItem {
  key: string;
  filename: string;
  title: string;
  description: string;
  row_count: number;
  column_count: number;
  columns: string[];
  missing_values_detected: number;
  data_classification: string;
}

export interface DatasetRecordsResponse {
  key: string;
  filename: string;
  title: string;
  description: string;
  data_classification: string;
  total_rows: number;
  filtered_rows: number;
  columns: string[];
  column_dtypes?: Record<string, string>;
  raw_missing_values: number;
  quality_report: {
    missing_values_before: number;
    missing_values_after: number;
    imputed_columns: Record<string, number>;
    row_count: number;
  };
  numeric_stats: {
    column: string;
    min: number;
    mean: number;
    median: number;
    max: number;
  }[];
  records: Record<string, string | number | null>[];
}

export interface IntelligenceRecord {
  zone_id: string;
  district: string;
  mandal_zone: string;
  disaster_type: string;
  observed_severity: 'Low' | 'Moderate' | 'High' | 'Critical' | string;
  ml_predicted_severity: 'Low' | 'Moderate' | 'High' | 'Critical' | string;
  ml_confidence_pct: number;
  risk_score: number;
  rainfall_mm: number;
  wind_speed_kmph: number;
  river_water_level_m: number;
  storm_surge_m: number;
  barometric_pressure_hpa: number;
  affected_population: number;
  vulnerable_population: number;
  observed_shelter_demand: number;
  ml_predicted_shelter_demand: number;
  ml_predicted_response_min: number;
  historical_high_risk_events: number;
  infrastructure_vulnerability: number;
  evacuation_priority: string;
  advisory_status: string;
}

export interface DisasterIntelligenceResponse {
  scenario_id: string;
  scenario_name: string;
  disaster_type: string;
  data_classification: string;
  ml_methodology: {
    classifier: string;
    regressor: string;
    features_used: string[];
    class_labels: string[];
    note: string;
  };
  records: IntelligenceRecord[];
  disaster_type_distribution: {
    disaster_type: string;
    records: number;
    avg_risk_score: number;
    total_exposed: number;
  }[];
  historical_scenario_trends: {
    scenario_id: string;
    scenario_name: string;
    disaster_type: string;
    avg_rainfall_mm: number;
    peak_flood_m: number;
    total_affected: number;
    avg_risk_score: number;
    critical_districts: number;
  }[];
}

export interface MlEvaluationResponse {
  data_classification: string;
  dataset_records_evaluated: number;
  validation_strategy: string;
  classification: {
    model_name: string;
    target: string;
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    labels: string[];
    confusion_matrix: number[][];
    per_class_metrics: {
      label: string;
      support: number;
      precision: number;
      recall: number;
      f1_score: number;
    }[];
  };
  regression_shelter_demand: {
    model_name: string;
    target: string;
    mae: number;
    rmse: number;
    r2: number;
    unit: string;
  };
  regression_response_time: {
    model_name: string;
    target: string;
    mae: number;
    rmse: number;
    r2: number;
    unit: string;
  };
  feature_importances: {
    feature: string;
    classification_importance: number;
    regression_importance: number;
  }[];
  residual_samples: {
    record: string;
    district: string;
    actual_shelter_demand: number;
    predicted_shelter_demand: number;
    actual_response_min: number;
    predicted_response_min: number;
  }[];
}
