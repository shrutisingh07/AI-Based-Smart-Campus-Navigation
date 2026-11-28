# API Documentation — GCU Navigate

Base URL: `http://127.0.0.1:8000` (Interactive OpenAPI docs available at `/docs`).

## Authentication Endpoints (`/api/auth`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new `student` account and receive a JWT token. |
| `POST` | `/api/auth/login` | Public | Authenticate with email + password and receive a JWT token. |
| `POST` | `/api/auth/logout` | Bearer | Confirm logout. |
| `GET` | `/api/auth/admin-setup-status` | Public | Returns `{ admin_exists, requires_bootstrap_secret }`. |
| `POST` | `/api/auth/bootstrap-admin` | Public (0 admins only) | Creates the very first `admin` account; permanently disabled (`403`) once an admin exists. |
| `POST` | `/api/auth/forgot-password` | Public | Issues a 15-minute single-use password reset token (local dev mode). |
| `POST` | `/api/auth/reset-password` | Public | Resets password using a valid reset token. |
| `GET` | `/api/auth/me` | Bearer | Fetch current user profile. |
| `PUT` | `/api/auth/me` | Bearer | Update `full_name`, `department`, and `student_id_code`. |

## Campus & Navigation Endpoints (`/api`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health check. |
| `GET` | `/api/locations` | Public | Search & filter locations (`q`, `dashboard_category`, `has_coordinates`). |
| `GET` | `/api/locations/{location_id}` | Public | Fetch single location details. |
| `GET` | `/api/paths` | Public | List pedestrian paths (`survey_status`, `accessible_only`). |
| `GET` | `/api/demo-graph` | Public | Returns the 14-node Sample / Demonstration graph for benchmarking. |
| `POST` | `/api/navigate` | Optional Bearer | Computes shortest route using `A*` or `SPFA` on `verified` or `demo` graph. Logs trip to history when authenticated. |
| `POST` | `/api/compare-algorithms` | Public | Runs `A*`, `SPFA`, `Dijkstra`, and `BFS` on identical graph & endpoints and returns measured metrics. |
| `POST` | `/api/assistant/query` | Public | Natural-language campus assistant grounded in `CampusLocation`. |
| `POST` | `/api/voice/command` | Public | Two-turn voice transcript handler (`confirm_destination` -> `start_navigation`). |

## Student Activity Endpoints (`/api/user`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/user/favorites` | Bearer | List saved favorite locations. |
| `POST` | `/api/user/favorites/{location_id}` | Bearer | Bookmark a location. |
| `DELETE` | `/api/user/favorites/{location_id}` | Bearer | Remove a favorite. |
| `GET` | `/api/user/history` | Bearer | List recent navigation history + top 5 frequently visited destinations. |
| `DELETE` | `/api/user/history` | Bearer | Clear navigation history. |
| `GET` | `/api/user/search-history` | Bearer | List recent search queries. |
| `POST` | `/api/user/search-history` | Bearer | Record a search query. |
| `DELETE` | `/api/user/search-history` | Bearer | Clear search history. |

## Administrator Endpoints (`/api/admin`, Requires `role == "admin"`)

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | Dataset counts, pending coordinates/paths, shared-pin diagnostics. |
| `POST` | `/api/admin/locations` | Add a campus location (with coordinate range validation). |
| `PUT` | `/api/admin/locations/{location_id}` | Update location details or GPS coordinates. |
| `DELETE` | `/api/admin/locations/{location_id}` | Delete location and attached path records. |
| `POST` | `/api/admin/paths` | Add a path (`Verified` requires `distance_m > 0`). |
| `PUT` | `/api/admin/paths/{path_id}` | Update distance, walking time, accessibility, or survey status. |
| `DELETE` | `/api/admin/paths/{path_id}` | Delete a path. |
| `POST` | `/api/admin/dataset/preview` | Upload `.xlsx` or `.csv` to validate columns, duplicate IDs, and coordinate bounds before commit. |
| `POST` | `/api/admin/dataset/confirm` | Persist validated preview data to SQLite/SQL. |
| `GET` | `/api/admin/dataset/export` | Download live 2-sheet Excel workbook (`Campus_Locations`, `Campus_Paths`). |
