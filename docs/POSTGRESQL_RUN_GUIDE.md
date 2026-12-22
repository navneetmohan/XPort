# Running XPort with PostgreSQL

You can run XPort on **PostgreSQL** in two ways depending on whether you want the full Docker Compose stack or local development servers.

---

## Option 1: Run Everything with Docker Compose (Recommended)

Your `.env` and `docker-compose.yml` are already configured for PostgreSQL (`postgres:15-alpine`).

1. **Start all services** (PostgreSQL, Redis, Backend, Celery Worker, Celery Beat, Frontend, Nginx):
   ```powershell
   docker compose up -d --build
   ```
2. **Apply Alembic migrations** against PostgreSQL:
   ```powershell
   docker compose exec backend alembic upgrade head
   ```
3. **Verify PostgreSQL is connected:**
   Open `http://localhost/api/v1/health` (or run `Invoke-RestMethod http://localhost/api/v1/health`) and confirm:
   ```json
   "database": "connected"
   ```
4. **Open the UI:** `http://localhost/`

---

## Option 2: Run Backend & Frontend Locally Against PostgreSQL

Because `.env` uses the Docker service hostname `postgres` (`postgresql://postgres:postgres@postgres:5432/xport_db`), running `uvicorn` directly on Windows will fail to resolve `postgres` and fall back to `xport_local.db` unless you point `DATABASE_URL` to `localhost`.

1. **Start PostgreSQL and Redis** (either installed locally on ports `5432`/`6379`, or via Docker):
   ```powershell
   docker compose up -d postgres redis
   ```
2. **Set `DATABASE_URL` and Redis URLs to `localhost` in your shell** (or temporarily in `.env` for local runs):
   ```powershell
   $env:DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/xport_db"
   $env:REDIS_URL = "redis://localhost:6379/0"
   $env:CELERY_BROKER_URL = "redis://localhost:6379/0"
   $env:CELERY_RESULT_BACKEND = "redis://localhost:6379/0"
   ```
3. **Apply Alembic migrations:**
   ```powershell
   Push-Location backend
   ..\.venv\Scripts\python.exe -m alembic upgrade head
   Pop-Location
   ```
4. **Start the Backend, Celery Worker, and Frontend** (in separate terminals, with the same environment variables):
   - **Backend:**
     ```powershell
     Push-Location backend
     ..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
     ```
   - **Celery Worker:**
     ```powershell
     Push-Location backend
     ..\.venv\Scripts\python.exe -m celery -A app.core.celery_app.celery worker --loglevel=info --pool=solo
     ```
   - **Frontend:**
     ```powershell
     Push-Location frontend
     npm run dev
     ```
5. **Verify PostgreSQL is active:**
   Check `http://localhost:8000/api/v1/health` — `"database"` should be `"connected"`, and the backend startup log will show:
   `Connected to PostgreSQL database.` (instead of falling back to `xport_local.db`).
