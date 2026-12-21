# XPort — Explainable Multi-Objective Portfolio Optimization Framework

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Celery](https://img.shields.io/badge/Celery-5.3%2B-37814A?logo=celery&logoColor=white)](https://docs.celeryq.dev/)
[![pymoo](https://img.shields.io/badge/pymoo-NSGA--II-orange)](https://pymoo.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

**An Explainable Multi-Objective Portfolio Optimization Framework for Personalized Investment Planning**

Repository: [https://github.com/navneetmohan/XPort](https://github.com/navneetmohan/XPort)

---

## 1. Project Overview

**XPort** is a full-stack decision-support platform for retail investment planning. Traditional portfolio allocation tools typically rely on single-objective or mean-variance heuristics (such as Markowitz optimization) and operate as opaque black boxes, offering little insight into why specific assets or weights are recommended.

XPort addresses these limitations by:
- **Multi-Objective Optimization:** Formulating asset allocation with the **NSGA-II** evolutionary algorithm to generate Pareto-optimal trade-offs across competing financial goals rather than a single rigid weighting.
- **Automated Market Data & Feature Engineering:** Acquiring historical OHLCV data, validating data quality, and computing technical indicators (SMA, EMA, Wilder's RSI, MACD, daily returns, and rolling volatility) without look-ahead leakage.
- **Explainable AI (XAI) *(Planned)*:** Pairing portfolio recommendations with **SHAP** feature attributions and rule-based natural-language rationales so retail investors can understand the drivers behind each allocation.

> **Current Development Snapshot:** The project foundation, market data acquisition pipeline, data preprocessing, technical feature engineering, PostgreSQL/Alembic persistence (`0001`–`0005`, with SQLite fallback), Celery/Redis task orchestration, **Stage 7 NSGA-II multi-objective portfolio optimization** (3 objectives: expected return, volatility, liquidity, plus inflation-adjusted real return, bound/risk constraints, and Pareto frontier selection), and **Dashboard Pareto & allocation visualization** are implemented. User authentication, investor profile persistence, SHAP explainability, historical backtesting, what-if simulation, and production monitoring remain planned or exist as UI/API placeholders.

---

## 2. Core Objectives

| Objective | Status | Current Implementation Notes |
| :--- | :--- | :--- |
| **Market Data Analysis & Technical Indicators** | **Completed** | Yahoo Finance ingestion, `DataPreprocessor` quality checks, and `FeatureEngineeringService` (SMA 20/50, EMA 20/50, RSI-14, MACD 12/26/9, returns, volatility). |
| **Multi-Objective Portfolio Optimization (NSGA-II)** | **Partially Implemented** | `PortfolioOptimizer` (`pymoo` NSGA-II) optimizes **3 objectives** (expected return, volatility, liquidity) on persisted features. The full 5-objective formulation (adding tax impact and inflation preservation) and user-constraint binding are planned. |
| **Portfolio Visualization & Decision Support** | **Partially Implemented** | Live `MarketDataPipelineView` on the Dashboard displays pipeline status, OHLCV tables, and technical indicators. Interactive Pareto frontier plots and allocation charts are placeholders. |
| **Personalized Portfolio Recommendations** | **Partially Implemented** | Asynchronous `POST /api/v1/recommendations` and `GET /api/v1/recommendations/{task_id}` run NSGA-II and persist JSON results, but are not yet linked to authenticated user profiles. |
| **SHAP-Based Explainability** | **Planned** | Intended `shap` attribution and rule-based explanation generator are not yet implemented (`GET /api/v1/recommendations/{id}/explanation` returns HTTP `501`). |

---

## 3. Technology Stack

Only technologies verified in [backend/requirements.txt](backend/requirements.txt), [backend/pyproject.toml](backend/pyproject.toml), [frontend/package.json](frontend/package.json), and [docker-compose.yml](docker-compose.yml) are listed below:

| Category | Technologies in Repository |
| :--- | :--- |
| **Frontend** | React 18, TypeScript 5.4, Vite 5, React Router DOM 6, Zustand 4.5, Lucide React |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX |
| **Database** | PostgreSQL 15 (`postgres:15-alpine`), SQLAlchemy 2.0, Alembic 1.13+, `psycopg2-binary`, SQLite (standalone local fallback) |
| **Optimization** | `pymoo` (NSGA-II multi-objective evolutionary algorithm), NumPy |
| **Data Engineering** | `yfinance` (Yahoo Finance OHLCV), `pandas`, PyYAML (`config/instruments.yaml`) |
| **Background Processing** | Celery 5.3+ (Worker & Beat scheduler), Redis 7 (`redis:7-alpine`) |
| **AI / Machine Learning** | *Planned* (`shap` and ML explainability dependencies are not yet installed) |
| **Infrastructure & Deployment** | Docker, Docker Compose, Nginx reverse proxy, GitHub Actions CI (`.github/workflows/`) |
| **Testing** | Pytest, `pytest-asyncio`, Vitest, React Testing Library, JSDOM |
| **Monitoring** | *Planned* (Prometheus/Grafana/Flower planned for Stage 12; basic `/api/v1/health` probe implemented) |

---

## 4. System Architecture

The diagram below illustrates the intended end-to-end XPort architecture and clearly distinguishes **implemented** components from **partially implemented** and **planned** components:

```mermaid
flowchart TB
    User["Retail Investor (Browser)"] --> Nginx["Nginx Reverse Proxy (Port 80) [Implemented]"]
    Nginx -->|"/*"| Frontend["React + TypeScript + Zustand SPA [Partially Implemented]"]
    Nginx -->|"/api/*"| Backend["FastAPI Backend (REST API) [Partially Implemented]"]

    subgraph Pipeline["Market Data & Feature Pipeline [Implemented]"]
        Beat["Celery Beat (Cron: 0 12 * * 1-5)"] --> Worker["Celery Worker / Local Fallback"]
        Backend -->|"POST /market-data/refresh"| Worker
        Worker --> YF["YahooFinanceService (yfinance)"]
        YF --> Prep["DataPreprocessor (Quality Audit)"]
        Prep --> Feat["FeatureEngineeringService (SMA, EMA, RSI, MACD)"]
        Feat --> DB[("PostgreSQL 15 / SQLite Fallback")]
    end

    subgraph Optimization["Optimization & XAI Pipeline"]
        Backend -->|"POST /recommendations"| Orch["Recommendation Orchestrator [Partially Implemented]"]
        Orch --> Redis[("Redis 7 Broker [Implemented]")]
        Redis --> NSGA["NSGA-II Engine (pymoo: 3/5 Objectives) [Partially Implemented]"]
        NSGA --> DB
        NSGA -.->|"Planned"| SHAP["SHAP Explainability & Rules [Planned]"]
        SHAP -.-> DB
    end
```

---

## 5. Current Development Status

Status classifications reflect direct inspection of the codebase rather than roadmap projections:

| Module | Current Status | Description |
| :--- | :--- | :--- |
| **Project Foundation & Repository Structure** | **Completed** | Monorepo layout (`backend/`, `frontend/`, `config/`, `nginx/`, `docs/`, `tests/`), CI workflows (`.github/workflows/`), and environment templates. |
| **Financial Market Data Acquisition** | **Completed** | `YahooFinanceService`, `MarketDataService`, `DataPreprocessor` (sorting, deduplication, OHLC bounds, gap checks), and curated universe in `config/instruments.yaml`. |
| **Feature Engineering** | **Completed** | `FeatureEngineeringService` computing SMA (20, 50), EMA (20, 50), Wilder's RSI (14), MACD (12, 26, 9), daily return, and rolling volatility without look-ahead leakage. |
| **Database Integration** | **Partially Implemented** | SQLAlchemy models and Alembic migrations (`0001`–`0004`) exist for `market_data`, `engineered_features`, and `portfolio_recommendations`, with automatic SQLite fallback (`xport_local.db`). `users` and `investor_profiles` tables are not yet created. |
| **Celery & Redis Integration** | **Partially Implemented** | Celery worker, Beat schedule (`0 12 * * 1-5`), `refresh_market_data_task`, `sync_market_data_task`, and `run_portfolio_optimization_task` are implemented with FastAPI `BackgroundTasks` fallback when Redis is offline. |
| **API Development** | **Partially Implemented** | Health, market-data, features, and recommendation submission/status endpoints are operational; `/api/v1/profiles/*`, `/api/v1/whatif/*`, `/recommendations/{id}/explanation`, and `/recommendations/{id}/backtest` return HTTP `501`. |
| **NSGA-II Optimization** | **Completed (3 Objectives)** | `PortfolioOptimizer` (`pymoo` NSGA-II) optimizes expected return, volatility, and liquidity with simplex/bound/volatility constraints, computes `real_return` and `correlation_matrix`, filters non-dominated candidates, and selects a `recommended_portfolio_id` by `risk_tolerance`. Full tax-lot impact optimization requires additional tax/holding-period data. |
| **Backend Implementation** | **Partially Implemented** | Core FastAPI app, repositories, market-data/feature services, and optimizer service are implemented; profile service and auth middleware are not yet built. |
| **Frontend Implementation** | **Partially Implemented** | React + Vite + Zustand routing, `MarketDataPipelineView`, and live NSGA-II `Dashboard` (`useRecommendationStore` + `recommendationService`) are functional; `Profile`, `Login`, `Explainability`, `Backtesting`, and `WhatIf` pages use mock/static data. |
| **Portfolio Visualization** | **Partially Implemented** | Live pipeline metrics, OHLCV/feature modals, recommended allocation bars, and an interactive SVG Pareto frontier scatter plot work on the Dashboard; SHAP attribution and backtest equity charts remain placeholders. |
| **Docker Deployment** | **Completed** | `docker-compose.yml`, service `Dockerfiles`, healthchecks, persistent volumes (`postgres_data`, `redis_data`), and Nginx routing are configured. |
| **Authentication** | **Planned** | `useAuthStore` uses a hardcoded demo user (`loginMock`); Google OAuth 2.0 and JWT verification are not implemented. |
| **SHAP Explainability** | **Planned** | No `shap` dependency or rule-based explanation service exists; explanation endpoint returns HTTP `501`. |
| **Historical Backtesting** | **Planned** | `Backtesting.tsx` displays static placeholder metrics; backend `/backtest` endpoint returns HTTP `501`. |
| **What-If Simulation** | **Planned** | `WhatIf.tsx` is a static UI mockup; backend `/api/v1/whatif` endpoints return HTTP `501`. |
| **Monitoring** | **Planned** | Prometheus, Grafana, and Celery Flower are not configured; only `/api/v1/health` and `health_check` task exist. |

---

## 6. Repository Structure

```text
XPort/
├── .github/workflows/          # GitHub Actions CI for backend (pytest) and frontend (build + vitest)
├── config/
│   └── instruments.yaml        # Curated multi-asset instrument universe (NSE equities, ETFs, cash)
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/   # REST routes (health, market_data, features, recommendations, 501 placeholders)
│   │   ├── core/               # Settings (config.py), Celery app & Beat schedule, instruments loader, tasks
│   │   ├── db/                 # SQLAlchemy DeclarativeBase and session management (PostgreSQL + SQLite fallback)
│   │   ├── models/             # ORM models: MarketData, EngineeredFeatures, PortfolioRecommendation
│   │   ├── repositories/       # Data access repositories with bulk upserts and coverage queries
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   ├── services/           # YahooFinanceService, DataPreprocessor, FeatureEngineeringService, PortfolioOptimizer
│   │   └── main.py             # FastAPI application entrypoint
│   ├── config/instruments.yaml # Backend-bundled copy of instrument universe configuration
│   ├── migrations/             # Alembic configuration and versions (0001 through 0004)
│   ├── tests/                  # Pytest unit and integration suite
│   ├── Dockerfile              # Backend Python 3.10 container image
│   ├── pyproject.toml          # Python packaging and pytest configuration
│   └── requirements.txt        # Pinned backend Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/         # Layout, Navbar, MarketDataPipelineView
│   │   ├── pages/              # Dashboard, Profile, Explainability, Backtesting, WhatIf, Login
│   │   ├── services/           # apiClient, healthService, marketDataService
│   │   ├── stores/             # Zustand stores (useAuthStore, useProfileStore, useMarketDataStore)
│   │   └── types/              # TypeScript domain interfaces
│   ├── Dockerfile              # Multi-stage Vite build + Nginx static server
│   ├── package.json            # Frontend dependencies and npm scripts
│   └── vite.config.ts          # Vite bundler and Vitest configuration
├── nginx/
│   ├── Dockerfile              # Edge reverse proxy image
│   └── nginx.conf              # Routes / to frontend and /api/ to backend
├── docs/
│   ├── architecture.md         # High-level SDD architecture summary
│   ├── DOCKER_RUN_GUIDE.md     # Step-by-step Docker UI startup guide
│   └── screenshots/            # Reference screenshots
├── infrastructure/
│   └── README.md               # Infrastructure notes and planned Stage 12 monitoring structure
├── tests/
│   └── test_compose_spec.py    # Docker Compose, Dockerfile, and .env.example validation tests
├── docker-compose.yml          # 7-service stack (postgres, redis, backend, celery-worker, celery-beat, frontend, nginx)
├── demo_nsga_output.py         # Launcher for backend NSGA-II demonstration script
├── .env.example                # Root environment variable template
├── pytest.ini                  # Root pytest discovery config (backend/tests, tests)
└── README.md                   # Project documentation
```

---

## 7. Getting Started

### Prerequisites
- **Docker Desktop** (or Docker Engine + Docker Compose v2) — recommended for full-stack execution
- For local non-Docker development: **Python 3.10+**, **Node.js 20+**, and optionally PostgreSQL 15 & Redis 7 (if offline, the backend falls back to SQLite `xport_local.db` and FastAPI `BackgroundTasks`)

### 1. Clone & Configure Environment
```bash
git clone https://github.com/navneetmohan/XPort.git
cd XPort
cp .env.example .env
```

Key variables defined in [.env.example](.env.example):
- `DATABASE_URL` (default in Docker: `postgresql://postgres:postgres@postgres:5432/xport_db`)
- `REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` (default: `redis://redis:6379/0`)
- `MARKET_DATA_DEFAULT_SYMBOLS`, `MARKET_DATA_DEFAULT_LOOKBACK_DAYS`, `MARKET_DATA_SYNC_CRON`
- `FEATURE_SMA_WINDOWS`, `FEATURE_EMA_WINDOWS`, `RSI_PERIOD`, `MACD_FAST_PERIOD`, `MACD_SLOW_PERIOD`, `MACD_SIGNAL_PERIOD`
- `VITE_API_BASE_URL` (default: `/api/v1`)

### 2. Start with Docker Compose (Recommended Default)

See also [docs/DOCKER_RUN_GUIDE.md](docs/DOCKER_RUN_GUIDE.md) for a Windows PowerShell walkthrough.

1. **Build and start all seven services** (`postgres`, `redis`, `backend`, `celery-worker`, `celery-beat`, `frontend`, `nginx`):
   ```bash
   docker compose up -d --build
   ```
2. **Apply Alembic database migrations to PostgreSQL** (required on first start and after pulling new migrations):
   ```bash
   docker compose exec backend alembic upgrade head
   ```
3. **Verify container health:**
   ```bash
   docker compose ps
   ```
4. **Access the application:**
   - Application UI (Nginx gateway): `http://localhost/`
   - Direct Frontend container: `http://localhost:3000/`
   - Swagger / OpenAPI Docs: `http://localhost/api/v1/docs`
   - Health Probe: `http://localhost/api/v1/health`

5. **Stop services:**
   ```bash
   docker compose down        # Preserves postgres_data and redis_data volumes
   docker compose down -v     # Stops containers and removes volumes
   ```

### 3. Local Development (Without Docker)

**Backend:**
```bash
python -m venv .venv
# Activate: .venv\Scripts\activate (Windows) or source .venv/bin/activate (Linux/macOS)
pip install -r backend/requirements.txt
cd backend
alembic upgrade head       # Optional if using PostgreSQL; SQLite fallback auto-creates tables
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev                # Starts Vite dev server on http://localhost:5173
```

### 4. Running Tests & Builds

- **Backend & Infrastructure Tests (`pytest`):**
  ```bash
  pytest -v
  ```
- **Frontend Unit Tests & Production Build (`vitest` + `tsc` + `vite`):**
  ```bash
  cd frontend
  npm test -- --run
  npm run build
  ```

---

## 8. Project Workflow

1. **User Authentication *(Planned)*:** Intended Google OAuth 2.0 login and JWT session management (currently mocked via `useAuthStore`).
2. **Investor Profile Creation *(Planned / UI Mock)*:** Intended persistence of risk tolerance, horizon, liquidity needs, and tax bracket (currently in-memory in `useProfileStore`; `/api/v1/profiles` returns `501`).
3. **Historical Market Data Acquisition *(Implemented)*:** `POST /api/v1/market-data/refresh` or Celery Beat triggers `YahooFinanceService` and `DataPreprocessor` to fetch, validate, and upsert OHLCV bars.
4. **Technical Indicator Computation *(Implemented)*:** `FeatureEngineeringService` computes SMA, EMA, RSI, MACD, daily returns, and rolling volatility and persists them in `engineered_features`.
5. **Portfolio Optimization using NSGA-II *(Partially Implemented)*:** `POST /api/v1/recommendations` dispatches `run_portfolio_optimization_task` to optimize 3 objectives (return, volatility, liquidity) via `pymoo` NSGA-II.
6. **SHAP-Based Explanation Generation *(Implemented – Stage 8)*:** `ExplainabilityService` uses `shap.KernelExplainer` over a deterministic portfolio evaluation scoring function (`PortfolioEvaluationModel`) and a leakage-free historical background dataset (`BackgroundDatasetBuilder`), paired with an independent `RuleBasedExplainer` to generate technical and investor-friendly explanations persisted in `explainability_results` and served via `GET /api/v1/recommendations/{id}/explanation`.
7. **Storage of Recommendation Results *(Implemented)*:** Pareto front results are stored as JSON in `portfolio_recommendations` and retrieved via `GET /api/v1/recommendations/{task_id}`.
8. **Portfolio Visualization & Scenario Analysis *(Implemented – Stage 9)*:** Market data, technical indicator inspection, interactive Pareto frontier visualization, SHAP explainability (`Explainability.tsx`), historical backtesting (`Backtesting.tsx`), and What-If scenario simulation (`WhatIf.tsx`) are live.

---

## 8.1 Stage 8: SHAP Explainability Engine & Rule-Based Explanations

- **Architecture:** Implemented modularly across `backend/app/services/shap_explainer.py`, `backend/app/services/rule_based_explainer.py`, and `backend/app/services/explainability_service.py`, with persistence in `explainability_results` (migration `0006_add_explainability_results`).
- **SHAP Methodology:** `ShapExplainer` uses model-agnostic `shap.KernelExplainer` over `PortfolioEvaluationModel` (a deterministic non-linear scalar evaluation function over portfolio-weighted features: `sma_ratio`, `ema_ratio`, `rsi_14`, `macd_histogram`, `daily_return`, and `rolling_volatility`, parameterized by investor `risk_tolerance`, `liquidity_score`, and `risk_free_rate`). SHAP values quantify how each observed indicator shifts the portfolio's evaluation score relative to the historical baseline and do not predict future investment returns.
- **Background Dataset Strategy:** `BackgroundDatasetBuilder` aligns complete historical `EngineeredFeatures` rows across the selected portfolio's positive-weight assets, separates the latest observation (to explain) from strictly earlier dates (preventing future-data leakage), requires at least 10 prior overlapping observations (`InsufficientExplainabilityDataError` otherwise), and deterministically samples up to 50 background rows.
- **Rule-Based Explanation Engine:** `RuleBasedExplainer` is independent of `shap` and converts ranked feature attributions into both a detailed `technical_explanation` and a plain-English `investor_explanation`, handling positive, negative, and neutral contributions without contradictory or predictive claims.
- **API & Async Support:** `GET /api/v1/recommendations/{recommendation_id}/explanation` (optional `?portfolio_id=`) returns persisted explanations when available or computes/persists them on demand (`404` missing recommendation/candidate, `409` not completed, `422` insufficient historical features). Celery task `generate_portfolio_explanation_task` is also registered for background computation.
- **Known Limitations:** Authentication (`users`) and investor profile persistence (`investor_profiles`) remain mocked/planned (`/api/v1/profiles` returns `501`), and `Backtesting` / `WhatIf` remain Stage 9 targets.

---

## 8.2 Stage 9: Historical Backtesting & What-If Simulation

- **Historical Backtesting (`BacktestingService`, `backtest_results`, migration `0007_add_backtest_whatif`):**
  - Evaluates a selected Pareto-optimal portfolio over a user-configured `[start_date, end_date]` window using aligned historical `MarketData` prices (`adj_close` with fallback to `close`).
  - **Metrics:** Final portfolio value, total return, CAGR, annualized volatility, Sharpe ratio (safe handling for zero volatility), Sortino ratio, downside deviation, maximum drawdown, daily return series, and portfolio value trajectory.
  - **Rebalancing & Transaction Costs:** Supports `"none"` (buy-and-hold with natural weight drift), `"monthly"`, and `"quarterly"` rebalancing on the first trading day of each new period, deducting configurable fractional transaction costs (`turnover * current_value * transaction_cost`) on entry and rebalancing trades. Does not model Indian statutory taxes (STT/GST/stamp duty) or market-impact slippage.
  - **Benchmark Comparison:** Optionally compares against a configurable benchmark (default `NIFTYBEES.NS`) over the exact same evaluation dates; gracefully marks benchmark unavailable if market data is missing.
  - **Look-Ahead Bias Prevention & Labeling:** Explicitly labels runs as `evaluation_mode="historical_in_sample"` because fixed Pareto weights are evaluated over a historical window; does not claim out-of-sample predictive validation.
  - **API & Async:** `POST /api/v1/recommendations/{id}/backtest` (`202 Accepted` via `run_backtest_task`), `GET /api/v1/recommendations/{id}/backtest`, and `GET /api/v1/recommendations/{id}/backtest/{backtest_id}`.
- **What-If Simulation (`WhatIfService`, `whatif_scenarios`, migration `0007_add_backtest_whatif`):**
  - Validates modified `RecommendationRequest` parameters (`risk_tolerance`, `investment_horizon`, `investment_amount`, `liquidity_preference`, `min_weight`, `max_weight`, `max_volatility`, `inflation_rate`, `risk_free_rate`, `pop_size`, `generations`, `seed`) and re-runs `PortfolioOptimizer` (NSGA-II) asynchronously via `run_whatif_scenario_task`.
  - **Isolation:** Scenarios are stored independently in `whatif_scenarios` linked via `parent_recommendation_id`; parent recommendations, Pareto sets, and SHAP explanations are never mutated.
  - **API:** `POST /api/v1/recommendations/{id}/whatif` (`202 Accepted`), `GET /api/v1/recommendations/{id}/whatif`, `GET /api/v1/recommendations/{id}/whatif/{scenario_id}`, and `DELETE /api/v1/recommendations/{id}/whatif/{scenario_id}`.
- **Frontend:** [Backtesting.tsx](frontend/src/pages/Backtesting.tsx) (`useBacktestingStore`) and [WhatIf.tsx](frontend/src/pages/WhatIf.tsx) (`useWhatIfStore`) provide configuration controls, polling, KPI cards, Recharts visualizations, and saved run/scenario history.

---

## 9. Future Development

Based on the actual gaps in the current repository, the remaining milestones are:
- **Authentication & User Profile Persistence:** Implement `users` and `investor_profiles` SQLAlchemy models, Alembic migrations, Google OAuth 2.0 / JWT auth, and CRUD endpoints under `/api/v1/profiles`.
- **Full 5-Objective NSGA-II Formulation:** Extend `PortfolioOptimizer` to include tax impact, inflation-adjusted purchasing power, and investor-specific constraints from persisted profiles.
- **Walk-Forward Out-of-Sample Backtesting & Indian Tax/Brokerage Modeling:** Extend `BacktestingService` with rolling walk-forward re-optimization and statutory cost modeling.
- **Monitoring & Observability:** Add Prometheus metrics, Grafana dashboards, and Celery task monitoring under `infrastructure/monitoring/`.

---

## 10. Project Information

- **Institution:** Rajagiri School of Engineering & Technology
- **Department:** Artificial Intelligence and Data Science
- **Project Team:**
  - Dhanvin Ranjith
  - Muhammed Fadi Sulaiman
  - Navneet Mohan
  - Saju Babu
- **Project Guide:** Ms. Megha V

---

## 11. Ethical AI & Disclaimer

XPort is developed as an academic decision-support framework. Portfolio outputs and analytical indicators are for educational and decision-support purposes only and do not constitute registered financial or investment advice.
