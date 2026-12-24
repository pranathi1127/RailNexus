# RAILNEXUS (SIH26027)

**An Intelligent Optimization Framework for Coordinated Railway Maintenance Block Planning**

RAILNEXUS extends existing departmental block-request workflows (such as the documented Vijayawada Division IBMS approach) with ML-assisted priority scoring, compatibility-aware block co-location, exact mathematical optimization (Google OR-Tools CP-SAT), discrete-event disruption replanning (SimPy), independent hard-constraint safety verification, and reproducible benchmarking.

## Architecture

- **Backend (`/backend`)**: Python, FastAPI, SQLAlchemy (PostgreSQL via `DATABASE_URL`, automatic SQLite fallback at `backend/data/railnexus.db` for local runs), Google OR-Tools CP-SAT, scikit-learn (`GradientBoostingRegressor` duration predictor and `RandomForestRegressor` risk scorer), NetworkX (compatibility matrix and precedence DAG), and SimPy (discrete-event disruption arrival).
- **Frontend (`/frontend`)**: React 19 with semantic CSS design tokens (60/30/10 mineral slate, warm archival surfaces, signal teal primary, muted ochre accent), light and dark modes via `color-scheme` and `light-dark()`, `IBM Plex Sans` and `IBM Plex Mono`, fluid golden-ratio-inspired typography scale, custom monoline SVG iconography, flat hairline borders (no drop shadows or gradients), Leaflet map plus offline SVG schematic fallback, Recharts analytics, interactive Gantt workspace, native `<dialog>` modals (including Terms of Use and Privacy Policy), and `@container`-based responsive tables.
- **Orchestration (`docker-compose.yml`)**: Optional PostgreSQL 16 + FastAPI backend + React frontend stack.

## Data Transparency

Station names and coordinates along the Vijayawada to Visakhapatnam trunk corridor reflect public railway geography (SCR / ECoR). Train movements (60), delays, maintenance requests (100), crews (30), equipment units (15), compatibility rules (14), and execution history records (240) are deterministically generated synthetic prototype inputs (`seed=42`). Every metric, safety check, and benchmark table is computed live by the backend solvers.

---

## First-Time Setup

Run these once if setting up on a new machine:

```bash
# 1. Backend Python virtual environment and dependencies
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cd ..

# 2. Frontend Node dependencies
cd frontend
npm install
cd ..
```

---

## Running the Application (Subsequent Runs)

Open **two terminals** from the project root (`/Users/apple/Documents/Projects/RailNexus`).

### Terminal 1: Start the Backend API (port 8000)

```bash
cd backend
source .venv/bin/activate
python3 run.py
```

Or explicitly via `uvicorn`:

```bash
cd backend
source .venv/bin/activate
python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

On first launch, the backend automatically creates the database schema, seeds the 20-section corridor dataset, trains both scikit-learn models, runs the 6-agent planning pipeline with OR-Tools CP-SAT, and validates all 7 hard safety constraints.

- Backend health check: `http://127.0.0.1:8000/api/health`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### Terminal 2: Start the Frontend (port 3000)

```bash
cd frontend
npm start
```

Open `http://localhost:3000` in your browser. To point the frontend at a different backend host/port:

```bash
cd frontend
REACT_APP_API_URL=http://127.0.0.1:8000/api npm start
```

### Optional: Stop Running Servers

Press `Ctrl+C` in each terminal, or stop any background processes on ports 8000 and 3000:

```bash
lsof -ti:8000,3000 | xargs kill
```

---

## Optional: Run with PostgreSQL via Docker Compose

```bash
docker compose up --build
```

Stop and remove containers (keeping Postgres data volume):

```bash
docker compose down
```

---

## Useful Commands

### Reset the Prototype Dataset

From the UI sidebar (`Reset Demo Dataset`), or via API:

```bash
curl -X POST http://127.0.0.1:8000/api/dataset/reset
```

### Run Live Baseline & Ablation Benchmarks

From the **Validation & Approval** view (`Run Live Benchmark`), or via API:

```bash
curl -X POST http://127.0.0.1:8000/api/benchmarks/run \
  -H "Content-Type: application/json" \
  -d '{"scenario_count": 3, "horizon_end_min": 420}'
```

### Run Frontend Tests & Production Build

```bash
cd frontend
CI=true npm test -- --watchAll=false
CI=true npm run build
```

### Run Backend with Custom PostgreSQL URL (without Docker)

```bash
cd backend
source .venv/bin/activate
DATABASE_URL="postgresql://user:password@localhost:5432/railnexus" python3 run.py
```

---

## Five Application Screens

1. **Operations Overview**: Corridor KPIs (scheduled tasks, shared blocks, headway disruption, safety verification), planned vs. actual vs. ML-predicted durations, 6-agent orchestration trace, and highest-priority requests.
2. **Network Map**: Interactive Leaflet geographic corridor map (with light/dark basemaps) and offline SVG Schematic Diagram toggle, section filters, and train/block inspector.
3. **Block Planning**: OR-Tools CP-SAT solver controls (`w₁` to `w₄`, horizon, compatibility/buffer/ML toggles), interactive Maintenance Gantt chart (click any block to inspect or log actual completion to retrain ML), searchable Requests table, NetworkX Compatibility Matrix, and Crew/Equipment utilization.
4. **Simulation Studio**: Inject train delays, task overruns, crew outages, or equipment faults (SimPy + warm-started CP-SAT replanning) and inspect side-by-side task diffs with explanations.
5. **Validation & Approval**: 7-rule independent hard-constraint safety verifier, authorized official approval workflow with immutable audit trail, live baseline comparison & ablation study charts, and ML feature importance diagnostics.

## Key API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Service health and record counts |
| `GET` | `/api/overview` | Dashboard KPIs, department breakdown, ML summary, top risks |
| `GET` | `/api/sections` | All 20 sections with trains and scheduled blocks |
| `GET` / `POST` | `/api/requests` | List or submit maintenance block requests |
| `PATCH` | `/api/requests/{id}` | Update a maintenance request |
| `POST` | `/api/requests/{id}/complete` | Record actual execution time and retrain ML models |
| `GET` | `/api/compatibility` | Compatibility rules, candidate shared groups, precedence DAG |
| `GET` | `/api/resources` | Crew and equipment availability and utilization |
| `POST` | `/api/optimize` | Run Greedy, Standard CP-SAT, or RAILNEXUS CP-SAT optimizer |
| `GET` | `/api/runs/latest` | Retrieve latest optimization run with blocks and validation |
| `POST` | `/api/simulate` | Simulate disruption and compute minimal-churn revised schedule |
| `POST` | `/api/runs/{id}/decision` | Record official Approval / Revision Requested decision |
| `POST` | `/api/benchmarks/run` | Execute live baseline comparison and ablation experiments |
| `POST` | `/api/ml/retrain` | Retrain duration and risk models from execution history |
| `POST` | `/api/dataset/reset` | Reset synthetic dataset and recompute baseline schedule |
