# Testing Documentation — GCU Navigate

## 1. Automated Backend Tests (`backend/tests/test_api.py`)

Executed with `pytest`:

```powershell
cd backend
python -m pytest tests/test_api.py -v
```

### Covered Scenarios
1. **Dataset Seeding & Search (`test_dataset_seeding_and_location_search`):** Verifies 75 locations load (`46` with coordinates, `29` pending), search filtering (`Library` / `Reference Library`), and category filtering (`Restrooms`).
2. **Authentication & RBAC (`test_registration_login_logout_and_role_permissions`):** Student registration, duplicate/invalid login rejection, role enforcement (`403` for student on `/api/admin/stats`), one-time first-admin bootstrap and lock-out on second attempt, and logout.
3. **Dataset Honesty / No Fabricated Routes (`test_unverified_paths_never_fabricate_route`):** Confirms default verified mode returns `connected: false` with a clear pending-survey explanation rather than inventing a straight-line route.
4. **Missing Coordinates & Invalid Endpoints (`test_missing_coordinates_warning_and_invalid_endpoints`):** Verifies warning emission for `Coordinate pending` locations (`GCU047`) and `404` on unknown IDs.
5. **Algorithm Comparison (`test_algorithms_and_comparison_on_demo_graph`):** Executes A*, SPFA, Dijkstra, and BFS on the 14-node demonstration graph; confirms A*, SPFA, and Dijkstra match on optimal weighted distance while BFS minimizes hop count.
6. **SPFA Negative-Cycle Detection (`test_spfa_negative_cycle_detection`):** Verifies SPFA detects a synthetic negative-weight cycle and aborts safely.
7. **Disconnected Graph Handling (`test_disconnected_graph_handling`):** Confirms all 4 algorithms cleanly return `connected: false` on isolated vertices.
8. **Admin Verification & Live Persistence (`test_admin_crud_verification_and_live_routing`):** Admin verifies `PATH001` and `PATH002`; student routes `GCU015 -> GCU022` via `GCU023` (`80.5 m`), and verifies navigation history & favorites persistence.
9. **AI Assistant & Voice Commands (`test_ai_assistant_and_voice_commands`):** Tests floor lookup (`Genetics Laboratory (UG)` -> `3rd floor`), ambiguity clarification (`library`), and two-turn voice confirmation (`Take me to the futsal ground` -> `Yes` -> `start_navigation`).
10. **Admin CSV Validation & 2-Sheet Export (`test_admin_csv_import_validation_and_export`):** Verifies duplicate ID and out-of-range latitude detection during CSV preview and 2-sheet `.xlsx` export (`Campus_Locations` + `Campus_Paths`).

---

## 2. Automated Frontend Tests (`frontend/src/tests/app.test.jsx`)

Executed with `vitest`:

```powershell
cd frontend
npm test
```

### Covered Scenarios
- Auth page renders Sign In / Student Sign Up tabs and toggles password visibility (`password` <-> `text`).
- AI Assistant panel submits a query, renders clarification match buttons, and triggers destination selection callback.

---

## 3. Browser-Dependent & Manual Verification

- **Web Speech API (`SpeechRecognition` & `SpeechSynthesis`):** Browser-dependent; supported in Google Chrome and Microsoft Edge over `localhost` or `https`. Automated tests verify the backend voice parser and UI text fallback; live microphone capture requires interactive browser permission.
- **Interactive Leaflet Map & Responsive Layout:** Verify pan/zoom/reset controls, shared-coordinate popups, route polylines, and mobile drawer navigation visually in a desktop and mobile viewport after launching both servers.
