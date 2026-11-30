"""
Mathematical QUBO (Quadratic Unconstrained Binary Optimisation) formulation
and exact QUBO-to-Ising Hamiltonian mapping for DSSAP — Disaster Decision Support System.

Minimises:
    E(x) = sum_i Q[i,i] x_i + sum_{i<j} Q[i,j] x_i x_j + offset
subject to x_i in {0, 1}.

Maps to Ising cost Hamiltonian via x_i = (1 - Z_i) / 2:
    H_C = const * I + sum_i h_i Z_i + sum_{i<j} J_{ij} Z_i Z_j
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Tuple

import numpy as np


@dataclass
class IsingHamiltonian:
    num_qubits: int
    h: np.ndarray  # linear Z_i coefficients, shape (n,)
    J: Dict[Tuple[int, int], float]  # quadratic Z_i Z_j coefficients for i < j
    offset: float  # constant energy shift


@dataclass
class QuboProblem:
    name: str
    variable_names: List[str]
    Q: np.ndarray = field(init=False)
    offset: float = 0.0

    def __post_init__(self) -> None:
        n = len(self.variable_names)
        self.Q = np.zeros((n, n), dtype=np.float64)

    @property
    def num_vars(self) -> int:
        return len(self.variable_names)

    def add_linear(self, i: int, weight: float) -> None:
        self.Q[i, i] += float(weight)

    def add_quadratic(self, i: int, j: int, weight: float) -> None:
        if i == j:
            self.Q[i, i] += float(weight)
        elif i < j:
            self.Q[i, j] += float(weight)
        else:
            self.Q[j, i] += float(weight)

    def add_constant(self, value: float) -> None:
        self.offset += float(value)

    def add_linear_equality_penalty(
        self,
        coeffs: Dict[int, float],
        target: float,
        penalty: float,
    ) -> None:
        """
        Adds penalty * (sum_{i} a_i x_i - target)^2 to the QUBO matrix.
        Since x_i^2 = x_i for binary variables:
          (sum a_i x_i - b)^2 = sum (a_i^2 - 2 b a_i) x_i + sum_{i<j} (2 a_i a_j) x_i x_j + b^2
        """
        items = list(coeffs.items())
        self.offset += penalty * (target ** 2)
        for i, a_i in items:
            self.add_linear(i, penalty * (a_i * a_i - 2.0 * target * a_i))
        for idx_a in range(len(items)):
            i, a_i = items[idx_a]
            for idx_b in range(idx_a + 1, len(items)):
                j, a_j = items[idx_b]
                self.add_quadratic(i, j, penalty * 2.0 * a_i * a_j)

    def add_exact_one_penalty(self, indices: List[int], penalty: float) -> None:
        """Adds penalty * (sum_{i in indices} x_i - 1)^2."""
        self.add_linear_equality_penalty({i: 1.0 for i in indices}, target=1.0, penalty=penalty)

    def add_at_most_one_penalty(self, indices: List[int], penalty: float) -> None:
        """Adds pairwise penalty * x_i * x_j for all i < j in indices."""
        for a in range(len(indices)):
            for b in range(a + 1, len(indices)):
                self.add_quadratic(indices[a], indices[b], penalty)

    def evaluate(self, bitstring: np.ndarray | List[int]) -> float:
        """Compute exact QUBO objective value E(x) = x^T Q x + offset."""
        x = np.asarray(bitstring, dtype=np.float64)
        return float(x @ self.Q @ x + self.offset)

    def evaluate_all_states(self) -> np.ndarray:
        """
        Vectorized evaluation of E(x) for all 2^n computational basis states.
        Index k corresponds to bitstring where qubit i has bit (k >> i) & 1
        (matching Qiskit little-endian qubit ordering).
        """
        n = self.num_vars
        num_states = 1 << n
        states = np.arange(num_states, dtype=np.uint32)
        bits = ((states[:, None] >> np.arange(n, dtype=np.uint32)) & 1).astype(np.float64)
        # E(x) = sum_i Q_ii x_i + sum_{i<j} Q_ij x_i x_j + offset
        energies = bits @ np.diag(self.Q) + self.offset
        rows, cols = np.triu_indices(n, k=1)
        upper_vals = self.Q[rows, cols]
        nz = np.abs(upper_vals) > 1e-12
        if np.any(nz):
            r_nz = rows[nz]
            c_nz = cols[nz]
            v_nz = upper_vals[nz]
            energies = energies + (bits[:, r_nz] * bits[:, c_nz]) @ v_nz
        return energies

    def to_ising(self) -> IsingHamiltonian:
        """
        Exact QUBO to Ising Hamiltonian conversion using x_i = (1 - Z_i) / 2.
        Guarantees <x|H_C|x> == E(x) for every x in {0, 1}^n.
        """
        n = self.num_vars
        h = np.zeros(n, dtype=np.float64)
        J: Dict[Tuple[int, int], float] = {}
        const = float(self.offset)

        for i in range(n):
            q_ii = float(self.Q[i, i])
            if abs(q_ii) > 1e-12:
                const += 0.5 * q_ii
                h[i] -= 0.5 * q_ii

        for i in range(n):
            for j in range(i + 1, n):
                q_ij = float(self.Q[i, j] + self.Q[j, i])
                if abs(q_ij) > 1e-12:
                    const += 0.25 * q_ij
                    h[i] -= 0.25 * q_ij
                    h[j] -= 0.25 * q_ij
                    J[(i, j)] = 0.25 * q_ij

        return IsingHamiltonian(num_qubits=n, h=h, J=J, offset=const)

    def summary(self) -> Dict[str, object]:
        n = self.num_vars
        nnz_linear = int(np.sum(np.abs(np.diag(self.Q)) > 1e-12))
        upper = np.triu(self.Q, k=1)
        nnz_quad = int(np.sum(np.abs(upper) > 1e-12))
        return {
            "problem_name": self.name,
            "num_variables": n,
            "linear_terms": nnz_linear,
            "quadratic_couplings": nnz_quad,
            "constant_offset": round(float(self.offset), 4),
            "variable_names": self.variable_names,
        }
