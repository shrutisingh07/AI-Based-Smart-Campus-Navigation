# GCU Navigate — AI-Based Smart Campus Navigation System

**University:** Garden City University, Bengaluru, India  
**Project Type:** Final-Year B.Tech Computer Science and Engineering Capstone Project  

GCU Navigate is a full-stack smart campus wayfinding platform built around Garden City University's actual campus location dataset (`75` signboard & GPS-collected locations, `46` GPS-pinned entries, `29` pending coordinates) and a verified-vs-pending pedestrian path graph.

---

## 1. Technology Stack & Migration from Original Report

The original project report referenced Python 3.x, Tkinter, Pandas, and CSV datasets for a desktop prototype. To deliver a modern, browser-based full-stack web application:

| Layer | Original Prototype | GCU Navigate Web Stack | Reason for Adjustment |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | Tkinter | React 18, Vite, JavaScript, Tailwind CSS, Lucide React | Enables responsive desktop/tablet/mobile browser access without desktop GUI installation. |
| **Mapping** | Static / Tkinter Canvas | Leaflet + React-Leaflet (OpenStreetMap) | Interactive pan/zoom, category markers, shared-pin handling, and route polyline rendering. |
| **Backend** | Local Python script | Python 3.13 + FastAPI + Uvicorn | High-performance REST APIs, Pydantic validation, OpenAPI docs, and clean separation of concerns. |
| **Database** | Flat CSV files | SQLite + SQLAlchemy ORM | Transactional persistence, relational user/history/favorites tables, and seamless migration path to PostgreSQL/MySQL via `DATABASE_URL`. |
| **Data Processing** | Pandas + CSV | Pandas + OpenPyXL + 2-sheet Excel (`.xlsx`) & CSV | Supports the required 2-sheet workbook (`Campus_Locations` + `Campus_Paths`), validation previews, and exports. |
| **Algorithms** | Conceptual routing | Custom Python A*, SPFA, Dijkstra, BFS | Fair, deterministic execution benchmarking with `perf_counter_ns()` and `tracemalloc`. |
| **Voice & AI** | — | Web Speech API (`SpeechRecognition` / `SpeechSynthesis`) + Grounded Dataset NLU (optional Gemini API) | Browser-native voice commands with text fallback; grounded campus Q&A that never fabricates university data. |
| **Charts** | — | Recharts | Renders real executed algorithm metrics (no fabricated numbers). |

---

## 2. Project Structure

```text
gcu-navigate/
├── backend/
│   ├── app/
│   │   ├── algorithms/          # Graph builder (verified + sample demo) & A*, SPFA, Dijkstra, BFS
│   │   ├── api/                 # FastAPI routers (auth, campus/navigation, user activity, admin)
│   │   ├── assistant/           # Dataset-grounded NLU & optional Gemini integration
│   │   ├── authentication/      # Scrypt password hashing, JWT creation/verification, RBAC
│   │   ├── database/            # SQLAlchemy engine & session management
│   │   ├── models/              # ORM models (User, CampusLocation, CampusPath, Favorites, History)
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── services/            # Excel/CSV seeding, validation preview, export
│   │   ├── voice/               # Voice command intent & two-turn confirmation parser
│   │   ├── config.py
│   │   └── main.py
│   ├── tests/
│   │   └── test_api.py          # Automated pytest suite
│   ├── create_admin.py          # Secure CLI script to create Administrator accounts
│   └── requirements.txt
├── frontend/
│   ├── public/gcu-logo.jpg      # User-provided official Garden City University logo
│   ├── src/
│   │   ├── components/          # Navbar, ProtectedRoute, CampusMap (Leaflet), AssistantPanel
│   │   ├── hooks/               # useAuth, useVoiceAssistant (Web Speech API)
│   │   ├── pages/               # AuthPage, StudentDashboard, ComparisonPage, AssistantPage, AdminDashboard, ProfilePage
│   │   ├── services/            # Fetch API client
│   │   ├── styles/              # Tailwind CSS + Leaflet overrides
│   │   ├── tests/               # Vitest + React Testing Library specs
│   │   └── utils/               # Category mapping & client Haversine helper
│   └── package.json
├── dataset/
│   ├── original_campus_locations.xlsx   # Untouched uploaded workbook
│   ├── campus_locations.xlsx            # 2-sheet workbook (Campus_Locations + Campus_Paths)
│   ├── campus_locations.csv
│   ├── campus_paths.csv
│   └── build_workbook.py
├── docs/
│   ├── installation.md
│   ├── api_documentation.md
│   ├── algorithm_documentation.md
│   └── testing_documentation.md
└── .env.example
```

---

## 3. Quick Start (Local Execution)

### Backend Setup

```powershell
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

API health check: `http://127.0.0.1:8000/api/health`  
Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 4. Secure First-Administrator Creation

Administrator credentials are **never** hardcoded in frontend or backend source code. Create the first administrator using either method:

1. **CLI Script (Recommended):**
   ```powershell
   cd backend
   python create_admin.py --name "GCU Admin" --email "admin@gardencity.university"
   ```
   You will be securely prompted for the password in the terminal.

2. **First-Time Web Setup Tab:**
   When zero administrator accounts exist in the database, the `/auth` page displays a **First Admin Setup** tab backed by `POST /api/auth/bootstrap-admin`. As soon as one administrator account is created, that endpoint permanently locks (`HTTP 403`). You may also set `ADMIN_BOOTSTRAP_SECRET` in `.env` to require a secret passphrase during initial setup.

---

## 5. Dataset Integrity & Sample Graph Policy

- **Campus_Locations (75 rows):** Preserves all coordinates, signboard numbers, `Coordinate_Source`, `Coordinate_Status`, and `Notes` from the uploaded workbook. Locations with `Coordinate pending` (`29` entries) remain searchable and selectable but are **never** plotted at invented map coordinates.
- **Campus_Paths (18 initial candidate rows):** Marked `Survey_Status = Pending` with blank `Distance_m` because straight-line GPS distance is **not** actual walking distance. Default **Verified GCU** routing uses only `Survey_Status = Verified` paths and never fabricates routes when no verified connection exists.
- **Sample / Demonstration Graph:** Clearly labeled on both the Student Dashboard (`Sample Demo` toggle) and Algorithm Comparison page (`Sample / Demonstration Graph`) so real A*, SPFA, Dijkstra, and BFS executions can be benchmarked immediately without falsifying university data.

---

## 6. Running Automated Tests

```powershell
# Backend tests (pytest)
cd backend
python -m pytest tests/test_api.py -v

# Frontend tests (Vitest + React Testing Library)
cd frontend
npm test

# Production build check
npm run build
```

---

## 7. External Reference Note

- `https://garden-path-pilot.base44.app`: Could not be inspected directly because external origin browser permission was declined during development; all UI, data structures, and routing workflows were designed directly from the project requirements and uploaded GCU dataset.
