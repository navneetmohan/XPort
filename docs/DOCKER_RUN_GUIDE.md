# Running and Viewing the XPort UI with Docker

Follow these steps in PowerShell from the project root (`z:\xx\XPort`) to start the full stack with Docker Compose and view the application UI.

## 1. Start Docker Desktop
Make sure **Docker Desktop** is running on Windows (wait until the Docker engine status shows as running).

## 2. Verify `.env` Exists
Check that `.env` is present in the project root (create it from `.env.example` if needed):
```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

## 3. Build and Start All Containers
Run the 7 services (`postgres`, `redis`, `backend`, `celery-worker`, `celery-beat`, `frontend`, and `nginx`):
```powershell
docker compose up -d --build
```

## 4. Apply Database Migrations
Initialize the PostgreSQL tables (`market_data`, `engineered_features`, `portfolio_recommendations`):
```powershell
docker compose exec backend alembic upgrade head
```

## 5. Verify Containers Are Healthy
```powershell
docker compose ps
```
Wait until `xport-postgres`, `xport-redis`, `xport-backend`, `xport-frontend`, and `xport-nginx` show `healthy` or `running`.

## 6. Open the Application UI
Open your browser and go to:
- **Main Application UI (via Nginx gateway):** `http://localhost/`
- **Direct Frontend Container (optional):** `http://localhost:3000/`
- **Backend API Docs (Swagger UI):** `http://localhost/api/v1/docs`
- **Backend Health Check:** `http://localhost/api/v1/health`

## 7. Populate Market Data from the UI (Optional)
1. On the **Dashboard**, locate the **Market Data & Feature Engineering Pipeline** panel.
2. Click **Refresh Market Pipeline** to trigger the Celery worker to fetch OHLCV data, clean it, compute technical indicators, and store everything in PostgreSQL.

## 8. Stopping & Troubleshooting
- Stop containers while keeping database/Redis data:
  ```powershell
  docker compose down
  ```
- Check logs anytime if something looks off:
  ```powershell
  docker compose logs -f
  ```
