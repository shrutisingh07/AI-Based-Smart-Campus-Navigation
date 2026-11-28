import io
import os
import sys
from pathlib import Path
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend/ is importable
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.algorithms.graph import CampusGraph, GraphEdge, GraphNode, build_demo_graph
from app.algorithms.pathfinding import astar_search, bfs_search, compare_algorithms, dijkstra_search, spfa_search
from app.database.session import Base, get_db
from app.main import app
from app.services.dataset_service import seed_initial_dataset


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("db") / "test_gcu.db"
    test_engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()
    seed_initial_dataset(db)
    db.close()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_dataset_seeding_and_location_search(client):
    res = client.get("/api/locations")
    assert res.status_code == 200
    data = res.json()
    assert data["total_count"] == 75
    assert data["with_coordinates_count"] == 46
    assert data["pending_coordinates_count"] == 29

    # Search for Library
    res_lib = client.get("/api/locations?q=Library")
    assert res_lib.status_code == 200
    names = [l["location_name"] for l in res_lib.json()["locations"]]
    assert "Library" in names
    assert "Reference Library" in names

    # Filter by category
    res_rest = client.get("/api/locations?dashboard_category=Restrooms")
    assert res_rest.status_code == 200
    assert res_rest.json()["filtered_count"] >= 9


def test_registration_login_logout_and_role_permissions(client):
    # Register student
    reg = client.post("/api/auth/register", json={
        "full_name": "Aarav Sharma",
        "email": "aarav@gcu.edu.in",
        "password": "StrongPassword123!",
        "department": "Computer Science",
        "student_id_code": "22BTCS001",
    })
    assert reg.status_code == 201
    student_token = reg.json()["access_token"]
    assert reg.json()["user"]["role"] == "student"

    # Student cannot access admin stats
    forbidden = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {student_token}"})
    assert forbidden.status_code == 403

    # Bootstrap first admin
    status_res = client.get("/api/auth/admin-setup-status")
    assert status_res.status_code == 200
    assert status_res.json()["admin_exists"] is False

    admin_reg = client.post("/api/auth/bootstrap-admin", json={
        "full_name": "Campus Admin",
        "email": "admin@gardencity.university",
        "password": "AdminPassword123!",
    })
    assert admin_reg.status_code == 201
    admin_token = admin_reg.json()["access_token"]
    assert admin_reg.json()["user"]["role"] == "admin"

    # Second bootstrap attempt must fail
    second_bootstrap = client.post("/api/auth/bootstrap-admin", json={
        "full_name": "Rogue Admin",
        "email": "rogue@gardencity.university",
        "password": "RoguePassword123!",
    })
    assert second_bootstrap.status_code == 403

    # Login & logout
    login_res = client.post("/api/auth/login", json={
        "email": "aarav@gcu.edu.in",
        "password": "StrongPassword123!",
    })
    assert login_res.status_code == 200
    logout_res = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {student_token}"})
    assert logout_res.status_code == 200

    # Invalid login
    bad_login = client.post("/api/auth/login", json={
        "email": "aarav@gcu.edu.in",
        "password": "WrongPassword",
    })
    assert bad_login.status_code == 401

    # Store tokens for downstream tests via client headers
    client.student_token = student_token
    client.admin_token = admin_token


def test_unverified_paths_never_fabricate_route(client):
    # Strict verified-only mode has 0 verified paths initially and must NOT fabricate a verified route
    res = client.post("/api/navigate", json={
        "from_location_id": "GCU023",
        "to_location_id": "GCU022",
        "algorithm": "A*",
        "dataset_mode": "verified",
        "include_pending_candidates": False,
    })
    assert res.status_code == 200
    body = res.json()
    assert body["connected"] is False
    assert body["total_distance_m"] is None
    assert "No verified walking paths" in body["reason"]

    # Candidate walkway mode routes across GCU GPS nodes while transparently tagging Pending status
    cand = client.post("/api/navigate", json={
        "from_location_id": "GCU023",
        "to_location_id": "GCU004",
        "algorithm": "A*",
        "dataset_mode": "verified",
        "include_pending_candidates": True,
    })
    assert cand.status_code == 200
    cbody = cand.json()
    assert cbody["connected"] is True
    assert cbody["has_estimated_segments"] is True
    assert cbody["route_verification_status"] == "Candidate Estimate (Pending Field Survey)"


def test_missing_coordinates_warning_and_invalid_endpoints(client):
    # GCU047 has pending coordinates
    res = client.post("/api/navigate", json={
        "from_location_id": "GCU023",
        "to_location_id": "GCU047",
        "algorithm": "SPFA",
        "dataset_mode": "verified",
    })
    assert res.status_code == 200
    assert len(res.json()["coordinate_warnings"]) == 1

    # Nonexistent location
    bad = client.post("/api/navigate", json={
        "from_location_id": "INVALID999",
        "to_location_id": "GCU022",
        "algorithm": "A*",
        "dataset_mode": "verified",
    })
    assert bad.status_code == 404


def test_algorithms_and_comparison_on_demo_graph(client):
    res = client.post("/api/compare-algorithms", json={
        "from_location_id": "DEMO_GATE",
        "to_location_id": "DEMO_WEST",
        "dataset_mode": "demo",
    })
    assert res.status_code == 200
    comp = res.json()
    assert comp["dataset_is_demo"] is True
    algos = {r["algorithm"]: r for r in comp["results"]}
    assert set(algos.keys()) == {"A*", "SPFA", "Dijkstra", "BFS"}

    for name, r in algos.items():
        assert r["connected"] is True
        assert r["nodes_explored"] > 0
        assert r["execution_time_ms"] >= 0

    # Optimal weighted algorithms must agree on shortest walking distance
    assert algos["A*"]["total_distance_m"] == algos["SPFA"]["total_distance_m"] == algos["Dijkstra"]["total_distance_m"]
    # BFS minimizes hops (takes 1-hop outer detour) so its weighted distance is >= optimal
    assert algos["BFS"]["hop_count"] <= algos["Dijkstra"]["hop_count"]
    assert algos["BFS"]["total_distance_m"] >= algos["Dijkstra"]["total_distance_m"]


def test_spfa_negative_cycle_detection():
    g = CampusGraph(is_demo=True, dataset_label="Negative Cycle Test")
    for nid in ("A", "B", "C"):
        g.add_node(GraphNode(nid, nid, "Test", None, None))
    g.add_edge(GraphEdge("E1", "A", "B", 5.0))
    g.add_edge(GraphEdge("E2", "B", "C", -10.0))
    g.add_edge(GraphEdge("E3", "C", "B", 2.0))  # Negative cycle B <-> C of total -8
    res = spfa_search(g, "A", "C")
    assert res["connected"] is False
    assert res["negative_cycle_detected"] is True


def test_disconnected_graph_handling():
    g = CampusGraph(is_demo=True, dataset_label="Disconnected Test")
    g.add_node(GraphNode("N1", "Start", "Test", 13.025, 77.707))
    g.add_node(GraphNode("N2", "Isolated", "Test", 13.026, 77.708))
    for fn in (astar_search, spfa_search, dijkstra_search, bfs_search):
        res = fn(g, "N1", "N2")
        assert res["connected"] is False
        assert res["path"] == []


def test_admin_crud_verification_and_live_routing(client):
    headers = {"Authorization": f"Bearer {client.admin_token}"}
    # Verify PATH004 (GCU023 -> GCU015) and PATH019 (GCU023 -> GCU022)
    u1 = client.put("/api/admin/paths/PATH004", headers=headers, json={
        "distance_m": 42.5,
        "estimated_walking_time_min": 0.6,
        "survey_status": "Verified",
    })
    assert u1.status_code == 200

    u2 = client.put("/api/admin/paths/PATH019", headers=headers, json={
        "distance_m": 38.0,
        "estimated_walking_time_min": 0.5,
        "survey_status": "Verified",
    })
    assert u2.status_code == 200

    # Now A* and SPFA on strict verified GCU graph should route GCU015 -> GCU022 via GCU023!
    nav_res = client.post(
        "/api/navigate",
        headers={"Authorization": f"Bearer {client.student_token}"},
        json={
            "from_location_id": "GCU015",
            "to_location_id": "GCU022",
            "algorithm": "A*",
            "dataset_mode": "verified",
            "include_pending_candidates": False,
        },
    )
    assert nav_res.status_code == 200
    body = nav_res.json()
    assert body["connected"] is True
    assert body["has_estimated_segments"] is False
    assert body["route_verification_status"] == "Verified Surveyed"
    assert body["path"] == ["GCU015", "GCU023", "GCU022"]
    assert body["total_distance_m"] == 80.5

    # Check user navigation history persisted
    hist = client.get("/api/user/history", headers={"Authorization": f"Bearer {client.student_token}"})
    assert hist.status_code == 200
    assert len(hist.json()["history"]) >= 1

    # Add & remove favorite
    fav_add = client.post("/api/user/favorites/GCU022", headers={"Authorization": f"Bearer {client.student_token}"})
    assert fav_add.status_code == 201
    favs = client.get("/api/user/favorites", headers={"Authorization": f"Bearer {client.student_token}"})
    assert any(f["location_id"] == "GCU022" for f in favs.json()["favorites"])


def test_ai_assistant_and_voice_commands(client):
    q1 = client.post("/api/assistant/query", json={"query": "Which floor is the Genetics Laboratory on?"})
    assert q1.status_code == 200
    assert "3rd floor" in q1.json()["answer"]
    assert q1.json()["external_ai_connected"] is False

    q2 = client.post("/api/assistant/query", json={"query": "Where is the library?"})
    assert q2.status_code == 200
    assert q2.json()["needs_clarification"] is True  # Library vs Reference Library

    v1 = client.post("/api/voice/command", json={"transcript": "Take me to the futsal ground"})
    assert v1.status_code == 200
    assert v1.json()["action"] == "confirm_destination"
    assert v1.json()["destination_id"] == "GCU018"

    v2 = client.post("/api/voice/command", json={
        "transcript": "Yes",
        "pending_destination_id": "GCU018",
    })
    assert v2.status_code == 200
    assert v2.json()["action"] == "start_navigation"
    assert v2.json()["destination_id"] == "GCU018"


def test_admin_csv_import_validation_and_export(client):
    headers = {"Authorization": f"Bearer {client.admin_token}"}
    # Invalid CSV with duplicate Location_ID & bad latitude
    bad_csv = (
        "Location_ID,Location_Name,Category,Latitude,Longitude\n"
        "GCU900,Test Hub,Building,13.025,77.707\n"
        "GCU900,Duplicate Hub,Building,95.0,77.707\n"
    ).encode("utf-8")
    prev = client.post(
        "/api/admin/dataset/preview",
        headers=headers,
        files={"file": ("test.csv", bad_csv, "text/csv")},
    )
    assert prev.status_code == 200
    assert prev.json()["valid"] is False
    assert len(prev.json()["errors"]) >= 1

    # Export workbook check
    exp = client.get("/api/admin/dataset/export", headers=headers)
    assert exp.status_code == 200
    xl = pd.ExcelFile(io.BytesIO(exp.content))
    assert "Campus_Locations" in xl.sheet_names
    assert "Campus_Paths" in xl.sheet_names
