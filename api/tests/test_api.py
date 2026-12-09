from fastapi.testclient import TestClient
import pytest
from sqlalchemy import text

from api.app.db import SessionLocal, engine, init_db
from api.app.loader import seed_database_if_empty
from api.app.main import app


@pytest.fixture(scope="module")
def client():
    init_db()
    with SessionLocal() as db:
        seed_database_if_empty(db)
    with TestClient(app) as c:
        yield c


def test_health_and_rings_list(client):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["loaded_rings"] >= 1
    res = client.get("/api/rings")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) >= 1
    rid = items[0]["ring_id"]
    detail = client.get(f"/api/rings/{rid}")
    assert detail.status_code == 200
    assert detail.json()["ground_truth"] is None  # hidden for analyst


def test_lens_privacy_redaction(client):
    rid = client.get("/api/rings").json()["items"][0]["ring_id"]
    ring = client.get(f"/api/rings/{rid}").json()
    bank = ring["banks"][0]
    lens = client.get(f"/api/rings/{rid}/lens?bank={bank}")
    assert lens.status_code == 200
    body = lens.json()
    assert body["is_federated_view"] is False
    for stub in body["external_stubs"]:
        assert stub["privacy_redacted"] is True
        assert stub["bank"] != bank

    if body["external_stubs"]:
        ext_tok = body["external_stubs"][0]["account_token"]
        acc = client.get(f"/api/accounts/{ext_tok}?perspective_bank={bank}")
        assert acc.status_code == 200
        assert acc.json()["privacy_redacted"] is True
        assert acc.json()["transactions"] == []


def test_decision_immutability(client):
    rid = client.get("/api/rings").json()["items"][0]["ring_id"]
    bad = client.post(f"/api/rings/{rid}/decision", json={"action": "escalate", "reason": "short"})
    assert bad.status_code == 422

    ok = client.post(
        f"/api/rings/{rid}/decision",
        json={"action": "escalate", "reason": "Confirmed cross-bank rapid split across 3 banks."},
    )
    assert ok.status_code == 201
    did = ok.json()["decision_id"]

    with engine.begin() as conn:
        with pytest.raises(Exception):
            conn.execute(text("UPDATE decisions SET action='dismiss' WHERE decision_id=:d"), {"d": did})
        with pytest.raises(Exception):
            conn.execute(text("DELETE FROM decisions WHERE decision_id=:d"), {"d": did})


def test_evaluator_sim_and_metrics(client):
    assert client.post("/api/sim/inject-ring").status_code == 403
    inj = client.post(
        "/api/sim/inject-ring",
        headers={"X-FraudMesh-Role": "evaluator"},
        json={"topology": "gather_scatter", "banks_count": 3},
    )
    assert inj.status_code == 201
    rid = inj.json()["ring_id"]
    gt = client.get(f"/api/sim/ground-truth/{rid}", headers={"X-FraudMesh-Role": "evaluator"})
    assert gt.status_code == 200
    assert gt.json()["is_ring"] is True

    poison = client.post("/api/sim/poison?bank=B&mode=signflip&enabled=true", headers={"X-FraudMesh-Role": "evaluator"})
    assert poison.status_code == 200
    assert poison.json()["robust_ring_recall"] > poison.json()["fedavg_ring_recall"]

    assert client.get("/api/metrics").status_code == 200
    assert client.get("/api/cases").status_code == 200
    assert client.get(f"/api/rings/{rid}/similar").status_code == 200
    assert client.get("/api/decisions").status_code == 200
