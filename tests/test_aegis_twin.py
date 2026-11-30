"""
End-to-end automated verification suite for DSSAP — Disaster Decision Support System.
Tests:
1. Synthetic dataset generation & schema integrity (all 7 CSVs).
2. Missing-value handling, imputation, and Scikit-learn severity scoring.
3. Mathematical QUBO-to-Ising Hamiltonian exact energy equivalence (<x|H_C|x> == x^T Q x + c).
4. Authentic Qiskit QAOA circuit construction & local Statevector simulation.
5. Resource allocation, shelter allocation, and evacuation route optimisers + classical baselines.
6. FastAPI REST endpoints & CSV download security confinement.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from backend.api.main import app
from backend.core.data_loader import DATA_DIR, DATASET_REGISTRY
from backend.core.preprocessing import assess_disaster_severity, load_clean_datasets
from backend.optimization.evacuation_optimizer import optimize_evacuation_routes
from backend.optimization.resource_optimizer import optimize_resource_allocation
from backend.optimization.shelter_optimizer import optimize_shelter_allocation
from backend.quantum.qaoa_solver import build_qaoa_circuit, solve_qubo_with_qaoa
from backend.quantum.qubo_builder import QuboProblem
from scripts.generate_datasets import DATA_CLASSIFICATION, generate_all_datasets


def test_dataset_generation_and_schema() -> None:
    counts = generate_all_datasets(DATA_DIR)
    assert len(counts) == 7
    for key, meta in DATASET_REGISTRY.items():
        path = Path(DATA_DIR) / meta["filename"]
        assert path.exists(), f"Missing generated dataset: {path}"
        assert counts[meta["filename"]] >= 20

    cleaned, reports = load_clean_datasets()
    for key, df in cleaned.items():
        assert len(df) > 0
        assert int(df.isna().sum().sum()) == 0, f"Unimputed nulls remain in {key}"
        assert (df["data_classification"] == DATA_CLASSIFICATION).all()

    # Verify Scikit-learn severity scoring outputs valid 0-100 range
    scored = assess_disaster_severity(cleaned["disaster_scenarios"])
    assert "composite_severity_score" in scored.columns
    assert scored["composite_severity_score"].between(0.0, 100.0).all()


def test_qubo_to_ising_exact_equivalence() -> None:
    qubo = QuboProblem("UnitTest_QUBO", ["x0", "x1", "x2", "x3"])
    qubo.add_linear(0, -1.5)
    qubo.add_linear(1, 0.8)
    qubo.add_linear(2, -2.1)
    qubo.add_linear(3, 1.2)
    qubo.add_quadratic(0, 1, 2.5)
    qubo.add_quadratic(1, 2, -1.4)
    qubo.add_quadratic(2, 3, 3.0)
    qubo.add_exact_one_penalty([0, 1, 2], penalty=4.0)

    ising = qubo.to_ising()
    all_qubo_energies = qubo.evaluate_all_states()

    for state_idx in range(1 << qubo.num_vars):
        bits = [(state_idx >> i) & 1 for i in range(qubo.num_vars)]
        z = [1.0 - 2.0 * b for b in bits]
        ising_energy = ising.offset + sum(ising.h[i] * z[i] for i in range(qubo.num_vars))
        for (i, j), j_val in ising.J.items():
            ising_energy += j_val * z[i] * z[j]
        assert np.isclose(ising_energy, qubo.evaluate(bits), atol=1e-9)
        assert np.isclose(ising_energy, all_qubo_energies[state_idx], atol=1e-9)


def test_qiskit_qaoa_circuit_and_solver() -> None:
    qubo = QuboProblem("ShelterToy", ["s0", "s1", "s2", "s3"])
    qubo.add_linear(0, 2.0)
    qubo.add_linear(1, -1.2)
    qubo.add_linear(2, 0.5)
    qubo.add_linear(3, 3.5)
    qubo.add_exact_one_penalty([0, 1, 2, 3], penalty=5.0)

    ising = qubo.to_ising()
    qc = build_qaoa_circuit(ising, np.array([0.4, 0.8]), np.array([0.6, 0.3]))
    ops = qc.count_ops()
    assert ops.get("h", 0) == 4
    assert ops.get("rx", 0) == 8
    assert ops.get("rzz", 0) > 0

    res = solve_qubo_with_qaoa(qubo, p_layers=2, shots=1024, maxiter=35)
    assert res.num_qubits == 4
    assert res.circuit_depth > 0
    assert res.approximation_ratio >= 0.90
    assert res.best_bitstring == [0, 1, 0, 0]
    assert len(res.convergence_trace) > 0
    assert len(res.top_sampled_states) > 0


def test_optimization_modules() -> None:
    res_out = optimize_resource_allocation("SCN-CYC-01", resource_type="Food Packets", p_layers=2, shots=512)
    assert res_out["summary_metrics"]["resource_types_optimized"] == 1
    assert len(res_out["allocations"]) > 0
    assert res_out["representative_circuit"]["num_qubits"] == 8

    shl_out = optimize_shelter_allocation("SCN-CYC-01", p_layers=2, shots=512)
    assert shl_out["summary_metrics"]["zones_assigned"] == 8
    assert shl_out["summary_metrics"]["qaoa_energy"] <= shl_out["summary_metrics"]["classical_energy"] + 1e-6

    evc_out = optimize_evacuation_routes("SCN-CYC-01", p_layers=2, shots=512)
    assert evc_out["summary_metrics"]["corridors_optimized"] >= 5
    assert evc_out["summary_metrics"]["qaoa_energy"] <= evc_out["summary_metrics"]["classical_energy"] + 1e-6


def test_fastapi_endpoints() -> None:
    client = TestClient(app)

    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "operational"

    r_scen = client.get("/api/scenarios")
    assert r_scen.status_code == 200
    assert len(r_scen.json()["scenarios"]) == 4

    r_over = client.get("/api/overview?scenario_id=SCN-CYC-01")
    assert r_over.status_code == 200
    assert r_over.json()["kpis"]["total_affected_population"] > 0

    r_mon = client.get("/api/monitoring?scenario_id=SCN-CYC-01")
    assert r_mon.status_code == 200
    assert len(r_mon.json()["districts"]) == 8

    r_res = client.post(
        "/api/optimize/resources",
        json={"scenario_id": "SCN-CYC-01", "resource_type": "Water Pumps", "p_layers": 2, "shots": 512},
    )
    assert r_res.status_code == 200
    assert r_res.json()["summary_metrics"]["avg_approximation_ratio"] >= 0.75

    r_shl = client.post("/api/optimize/shelters", json={"scenario_id": "SCN-CYC-01", "p_layers": 2, "shots": 512})
    assert r_shl.status_code == 200

    r_evc = client.post("/api/optimize/evacuation", json={"scenario_id": "SCN-CYC-01", "p_layers": 2, "shots": 512})
    assert r_evc.status_code == 200

    r_ds = client.get("/api/datasets")
    assert r_ds.status_code == 200
    assert len(r_ds.json()["datasets"]) == 7

    r_dl = client.get("/api/datasets/disaster_scenarios/download")
    assert r_dl.status_code == 200
    assert "text/csv" in r_dl.headers["content-type"]

    # Reject unknown / traversal keys
    r_bad = client.get("/api/datasets/..%2Fpackage.json/download")
    assert r_bad.status_code in (400, 404)
