r"""
Real Qiskit QAOA (Quantum Approximate Optimisation Algorithm) Circuit Builder
and Local Quantum Statevector Simulator for DSSAP — Disaster Decision Support System.

Constructs authentic Qiskit QuantumCircuit objects with:
- Hadamard superposition layer H^{\otimes n}
- Parameterized Cost Unitary U_C(gamma) via RZ and RZZ gates derived from Ising (h, J)
- Parameterized Mixer Unitary U_M(beta) via RX gates
Executes on Qiskit's Statevector simulator and performs shot-based sampling,
with classical SciPy COBYLA variational optimization of (gamma, beta).
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from qiskit import QuantumCircuit
from qiskit.quantum_info import Statevector
from scipy.optimize import minimize

from backend.quantum.qubo_builder import IsingHamiltonian, QuboProblem


@dataclass
class QAOAResult:
    problem_name: str
    best_bitstring: List[int]
    best_bitstring_str: str
    best_energy: float
    expected_energy: float
    exact_ground_energy: float
    exact_ground_bitstring: List[int]
    worst_energy: float
    approximation_ratio: float
    num_qubits: int
    p_layers: int
    shots: int
    circuit_depth: int
    gate_counts: Dict[str, int]
    optimal_gammas: List[float]
    optimal_betas: List[float]
    convergence_trace: List[Dict[str, float]]
    top_sampled_states: List[Dict[str, Any]]
    execution_time_ms: float
    simulator_backend: str
    qubo_summary: Dict[str, Any]


def build_qaoa_circuit(
    ising: IsingHamiltonian,
    gammas: np.ndarray,
    betas: np.ndarray,
    scale_factor: float = 1.0,
) -> QuantumCircuit:
    """
    Construct a genuine Qiskit QAOA QuantumCircuit for an Ising Hamiltonian.

    For each layer l = 0 .. p-1:
      U_C(gamma_l) = exp(-i * gamma_l * H_C_scaled)
                   = prod_i RZ(2 * gamma_l * h_i / scale) * prod_{i<j} RZZ(2 * gamma_l * J_ij / scale)
      U_M(beta_l)  = exp(-i * beta_l * sum_i X_i)
                   = prod_i RX(2 * beta_l)
    """
    n = ising.num_qubits
    p = len(gammas)
    qc = QuantumCircuit(n, name=f"QAOA_p{p}")

    # Initial uniform superposition |+>^{\otimes n}
    qc.h(range(n))

    for layer in range(p):
        gamma = float(gammas[layer])
        beta = float(betas[layer])

        # Cost Hamiltonian unitary
        for i in range(n):
            h_i = float(ising.h[i]) / scale_factor
            if abs(h_i) > 1e-12:
                qc.rz(2.0 * gamma * h_i, i)

        for (i, j), j_ij in ising.J.items():
            j_scaled = float(j_ij) / scale_factor
            if abs(j_scaled) > 1e-12:
                qc.rzz(2.0 * gamma * j_scaled, i, j)

        # Transverse-field mixer unitary
        for i in range(n):
            qc.rx(2.0 * beta, i)

    return qc


def solve_qubo_with_qaoa(
    qubo: QuboProblem,
    p_layers: int = 2,
    shots: int = 2048,
    maxiter: int = 45,
    seed: int = 77,
    feasibility_filter: Optional[Any] = None,
) -> QAOAResult:
    """
    Execute QAOA on a QUBO problem using Qiskit's local Statevector simulator.

    Steps:
    1. Convert QUBO -> exact Ising Hamiltonian (h, J, offset).
    2. Normalize phase angles by max coefficient magnitude for well-conditioned QAOA landscapes.
    3. Optimize variational parameters (gammas, betas) using COBYLA on Qiskit Statevector
       expectation values <psi(gamma, beta)|H_C|psi(gamma, beta)>.
    4. Sample measurement bitstrings (shots) from the optimized Qiskit quantum state.
    5. Compare against exact ground state energy (for n <= 14) to compute true approximation ratio.
    """
    t0 = time.perf_counter()
    n = qubo.num_vars
    if n == 0:
        raise ValueError("QUBO problem must contain at least 1 binary variable.")
    if n > 14:
        raise ValueError(
            f"Statevector QAOA block size {n} exceeds interactive local simulator cap (14 qubits)."
        )

    ising = qubo.to_ising()
    all_energies = qubo.evaluate_all_states()

    # Exact ground & worst energy for genuine approximation ratio verification
    exact_min_idx = int(np.argmin(all_energies))
    exact_ground_energy = float(all_energies[exact_min_idx])
    worst_energy = float(np.max(all_energies))
    exact_ground_bits = [(exact_min_idx >> i) & 1 for i in range(n)]

    # Normalize Hamiltonian coefficients for stable QAOA rotation angles
    max_coeff = max(
        float(np.max(np.abs(ising.h))) if n > 0 else 1.0,
        max((abs(v) for v in ising.J.values()), default=0.0),
        1e-6,
    )

    convergence_trace: List[Dict[str, float]] = []
    eval_counter = 0

    def expectation_objective(params: np.ndarray) -> float:
        nonlocal eval_counter
        gammas = params[:p_layers]
        betas = params[p_layers:]
        qc = build_qaoa_circuit(ising, gammas, betas, scale_factor=max_coeff)
        sv = Statevector.from_instruction(qc)
        probs = sv.probabilities()  # little-endian index matches evaluate_all_states()
        exp_val = float(np.dot(probs, all_energies))
        eval_counter += 1
        if eval_counter <= 60:
            convergence_trace.append(
                {
                    "iteration": eval_counter,
                    "expected_energy": round(exp_val, 4),
                    "ground_energy": round(exact_ground_energy, 4),
                }
            )
        return exp_val

    # Two warm-start schedules: linear quantum-annealing ramp + shifted ramp
    ramp_gamma = np.linspace(0.35, 0.95, p_layers)
    ramp_beta = np.linspace(0.65, 0.22, p_layers)
    init_candidates = [
        np.concatenate([ramp_gamma, ramp_beta]),
        np.concatenate([ramp_gamma * 0.65 + 0.15, ramp_beta * 0.8 + 0.1]),
    ]

    best_opt_params = init_candidates[0]
    best_opt_val = float("inf")

    for idx_start, x0 in enumerate(init_candidates):
        res = minimize(
            expectation_objective,
            x0,
            method="COBYLA",
            options={"maxiter": maxiter if idx_start == 0 else max(20, maxiter // 2), "rhobeg": 0.35},
        )
        if float(res.fun) < best_opt_val:
            best_opt_val = float(res.fun)
            best_opt_params = np.asarray(res.x, dtype=np.float64)

    opt_gammas = best_opt_params[:p_layers]
    opt_betas = best_opt_params[p_layers:]

    # Build final optimized Qiskit QuantumCircuit and simulate
    final_circuit = build_qaoa_circuit(ising, opt_gammas, opt_betas, scale_factor=max_coeff)
    final_sv = Statevector.from_instruction(final_circuit)
    final_probs = final_sv.probabilities()
    expected_energy = float(np.dot(final_probs, all_energies))

    # Perform authentic finite-shot measurement sampling from the Qiskit Statevector
    rng = np.random.default_rng(seed)
    sampled_indices = rng.choice(len(final_probs), size=shots, p=final_probs)
    unique_idx, counts = np.unique(sampled_indices, return_counts=True)

    # Sort sampled states by measurement frequency descending
    order = np.argsort(-counts)
    sampled_records: List[Dict[str, Any]] = []
    best_sampled_idx = int(unique_idx[order[0]])
    best_sampled_energy = float(all_energies[best_sampled_idx])

    # Select lowest-energy sampled bitstring (preferring feasible if filter supplied)
    best_feasible_idx: Optional[int] = None
    best_feasible_energy = float("inf")

    for pos in order:
        state_idx = int(unique_idx[pos])
        cnt = int(counts[pos])
        energy = float(all_energies[state_idx])
        bits = [(state_idx >> i) & 1 for i in range(n)]

        if energy < best_sampled_energy:
            best_sampled_energy = energy
            best_sampled_idx = state_idx

        if feasibility_filter is not None and feasibility_filter(bits):
            if energy < best_feasible_energy:
                best_feasible_energy = energy
                best_feasible_idx = state_idx

        if len(sampled_records) < 8:
            sampled_records.append(
                {
                    "bitstring": "".join(str(b) for b in bits),
                    "counts": cnt,
                    "probability": round(cnt / shots, 4),
                    "energy": round(energy, 4),
                }
            )

    chosen_idx = best_feasible_idx if best_feasible_idx is not None else best_sampled_idx
    chosen_bits = [(chosen_idx >> i) & 1 for i in range(n)]
    chosen_energy = float(all_energies[chosen_idx])

    # Approximation ratio normalized to [0, 1] relative to energy span
    energy_span = max(worst_energy - exact_ground_energy, 1e-9)
    approx_ratio = float(
        np.clip(1.0 - (chosen_energy - exact_ground_energy) / energy_span, 0.0, 1.0)
    )

    gate_counts = {str(k): int(v) for k, v in final_circuit.count_ops().items()}
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return QAOAResult(
        problem_name=qubo.name,
        best_bitstring=chosen_bits,
        best_bitstring_str="".join(str(b) for b in chosen_bits),
        best_energy=round(chosen_energy, 4),
        expected_energy=round(expected_energy, 4),
        exact_ground_energy=round(exact_ground_energy, 4),
        exact_ground_bitstring=exact_ground_bits,
        worst_energy=round(worst_energy, 4),
        approximation_ratio=round(approx_ratio, 4),
        num_qubits=n,
        p_layers=p_layers,
        shots=shots,
        circuit_depth=int(final_circuit.depth()),
        gate_counts=gate_counts,
        optimal_gammas=[round(float(g), 4) for g in opt_gammas],
        optimal_betas=[round(float(b), 4) for b in opt_betas],
        convergence_trace=convergence_trace,
        top_sampled_states=sampled_records,
        execution_time_ms=elapsed_ms,
        simulator_backend="Qiskit 2.x Local Statevector QAOA Simulator",
        qubo_summary=qubo.summary(),
    )
