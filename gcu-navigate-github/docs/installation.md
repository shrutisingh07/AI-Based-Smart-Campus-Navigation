# Installation & Environment Guide — GCU Navigate

## Prerequisites

- **Python:** 3.11+ (verified on Python 3.13.7)
- **Node.js:** 18+ and npm 9+ (verified on Node v22.17.0 / npm 10.9.2)
- **Browser:** Modern Chromium-based browser (Chrome or Edge) for full Web Speech API voice recognition support (text input fallback works in all browsers).

## 1. Environment Configuration

Copy `.env.example` to `.env` in the project root:

```powershell
copy .env.example .env
```

Key environment variables:
- `DATABASE_URL`: Defaults to `sqlite:///./gcu_navigate.db`. For PostgreSQL, use `postgresql+psycopg2://user:pass@localhost:5432/gcu_navigate`.
- `JWT_SECRET_KEY`: Random 32+ byte secret used to sign JWT tokens.
- `ADMIN_BOOTSTRAP_SECRET`: Optional secret required when creating the first administrator via `/api/auth/bootstrap-admin`.
- `GEMINI_API_KEY`: Optional Google Gemini API key for natural-language phrasing in the AI Assistant. If omitted, the app automatically uses its deterministic dataset-grounded NLU engine.

## 2. Backend Installation & Run

```powershell
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

On first startup, FastAPI automatically creates the SQLite schema and seeds `Campus_Locations` (`75` rows) and `Campus_Paths` (`18` pending candidate links) from `dataset/campus_locations.xlsx`.

## 3. Creating the First Administrator

```powershell
cd backend
python create_admin.py --name "Campus Admin" --email "admin@gardencity.university"
```

## 4. Frontend Installation & Run

```powershell
cd frontend
npm install
npm run dev
```

Vite serves the frontend on `http://localhost:5173` and proxies `/api/*` requests to `http://127.0.0.1:8000`.
