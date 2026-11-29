# DSSAP — Disaster Decision Support System
## Machine Learning, Quantum Optimization & Geospatial Evacuation Platform

DSSAP (Disaster Decision Support System) is a full-stack emergency preparedness and quantum optimization platform focused on cyclone and flood response across **Coastal Andhra Pradesh, India** (Visakhapatnam, Kakinada, Machilipatnam, Bapatla, Ongole, Nellore, Srikakulam, and Amalapuram).

> **Data Classification Notice:** All datasets in `data/` are **SYNTHETIC DEMONSTRATION DATA** generated reproducibly by `scripts/generate_datasets.py`. They do not represent official government records or live meteorological feeds.

---

## Core Architecture

1. **Synthetic Dataset Engine (`scripts/generate_datasets.py` → `data/`)**
   - Generates 7 logically linked CSV datasets with realistic decimal ranges, categorical severity/condition bands, coastal Andhra coordinates, and intentional missing values for imputation verification:
     - `disaster_scenarios.csv`
     - `resource_inventory.csv`
     - `affected_population.csv`
     - `shelter_capacity.csv`
     - `road_network.csv`
     - `evacuation_routes.csv`
     - `weather_conditions.csv`
2. **Quantum Optimisation Engine (`backend/quantum/`)**
   - `qubo_builder.py`: Formulates QUBO matrices $E(x) = x^T Q x + c$ with linear costs and quadratic penalty constraints (demand coverage, depot stock limits, shelter overcrowding, exact-one selection, blocked roads, and corridor congestion) and maps them identically to Ising Hamiltonians $H_C = C\cdot I + \sum_i h_i Z_i + \sum_{i<j} J_{ij} Z_i Z_j$.
   - `qaoa_solver.py`: Constructs genuine **Qiskit** `QuantumCircuit` QAOA ansätze ($H^{\otimes n}$, parameterized `RZ`/`RZZ` cost unitaries, and `RX` mixer unitaries for depth $p \in \{1,2,3\}$), executes on Qiskit's local `Statevector` simulator, optimises $(\boldsymbol{\gamma}, \boldsymbol{\beta})$ with SciPy COBYLA, samples finite-shot bitstrings, and computes true approximation ratios against exact $2^n$ ground states.
3. **Domain Optimisation & Classical Baselines (`backend/optimization/`)**
   - **Resource Allocation (`resource_optimizer.py`)**: Optimises Food Packets, Drinking Water, Medical Kits, Ambulances, Rescue Teams, and Water Pumps vs nearest-depot Classical Greedy baseline.
   - **Shelter Allocation (`shelter_optimizer.py`)**: Assigns vulnerable coastal zones to cyclone shelters considering capacity, distance, safety rating, and accessibility vs nearest-shelter baseline.
   - **Evacuation Route Optimisation (`evacuation_optimizer.py`)**: Models highways in **NetworkX**, extracts candidate corridors, and solves a de-conflicted global QUBO vs independent shortest-distance Dijkstra baseline.
4. **Backend & Frontend Stack**
   - **Python Backend**: FastAPI, Qiskit 2.x, Pandas, NumPy, SciPy, Scikit-learn (`MinMaxScaler` composite severity scoring), NetworkX (`backend/api/main.py`).
   - **Gateway & Frontend**: React 19, TypeScript, Tailwind CSS, Recharts, Leaflet interactive Coastal Andhra Pradesh GIS map (`src/`), served with Express + Vite gateway (`server.ts`) that automatically starts and proxies `/api/*` to FastAPI.

---

## Commands to Run & Verify

### 1. Generate / Regenerate Datasets
```bash
.venv/bin/python scripts/generate_datasets.py
```

### 2. Run Automated Tests (Datasets, QUBO-Ising Equivalence, Qiskit QAOA, FastAPI)
```bash
.venv/bin/python -m pytest -v tests/test_aegis_twin.py
```

### 3. Start Full Application (FastAPI + Qiskit Backend & React Frontend on Port 3000)
```bash
npm run dev
```

### 4. Standalone FastAPI Backend (Optional Direct Run on Port 8001)
```bash
.venv/bin/python -m uvicorn backend.api.main:app --host 127.0.0.1 --port 8001
```

### 5. Production Build
```bash
npm run build
npm run start
```
