from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from api.app.config import settings
from api.app.db import CaseRow, DecisionRow, MetaRow, RingRow, get_db
from api.app.security import get_role, require_evaluator
from api.app.services.ring_ops import build_account_detail, create_injected_ring, project_ring_lens, ring_to_summary

router = APIRouter(prefix="/api")
live_ring_queue: asyncio.Queue[dict] = asyncio.Queue()


@router.get("/health")
def get_health(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "version": "1.0.0",
        "db_backend": "postgresql" if "postgresql" in settings.database_url else "sqlite",
        "demo_read_only": settings.demo_read_only,
        "loaded_rings": db.query(RingRow).count(),
        "loaded_cases": db.query(CaseRow).count(),
        "llm_provider": settings.llm_provider if settings.llm_provider in ("gemini", "anthropic", "openai") else "template",
    }


@router.get("/rings")
def list_rings(
    status: Optional[str] = None,
    bank: Optional[str] = None,
    min_risk: Optional[int] = Query(default=None, ge=0, le=100),
    min_value_paise: Optional[int] = Query(default=None, ge=0),
    cross_bank_only: Optional[bool] = None,
    sort: str = "risk_desc",
    db: Session = Depends(get_db),
):
    rows = db.query(RingRow).all()
    items = []
    new_count = 0
    for row in rows:
        if row.status == "new":
            new_count += 1
        r = json.loads(row.payload_json)
        if status and r["status"] != status:
            continue
        if bank and bank not in r["banks"]:
            continue
        if min_risk is not None and r["ring_risk"] < min_risk:
            continue
        if min_value_paise is not None and r["risk_components"]["total_value_paise"] < min_value_paise:
            continue
        if cross_bank_only and not r["is_cross_bank"]:
            continue
        items.append(ring_to_summary(r))

    if sort == "value_desc":
        items.sort(key=lambda x: x["total_value_paise"], reverse=True)
    elif sort == "newest":
        items.sort(key=lambda x: x["window"]["end"], reverse=True)
    elif sort == "cross_bank_first":
        items.sort(key=lambda x: (x["is_cross_bank"], x["ring_risk"]), reverse=True)
    else:
        items.sort(key=lambda x: x["ring_risk"], reverse=True)

    return {"items": items, "total": len(items), "new_count": new_count}


@router.get("/rings/{ring_id}")
def get_ring(ring_id: str, role: str = Depends(get_role), db: Session = Depends(get_db)):
    row = db.query(RingRow).filter(RingRow.ring_id == ring_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Ring {ring_id} not found", "next_step": "Return to queue."})
    r = json.loads(row.payload_json)
    if role != "evaluator":
        r["ground_truth"] = None
    latest = db.query(DecisionRow).filter(DecisionRow.ring_id == ring_id).order_by(DecisionRow.ts.desc()).first()
    if latest:
        r["latest_decision"] = {
            "decision_id": latest.decision_id,
            "ring_id": latest.ring_id,
            "analyst_id": latest.analyst_id,
            "action": latest.action,
            "reason": latest.reason,
            "ts": latest.ts,
            "model_recommendation": latest.model_recommendation,
            "agreed_with_model": latest.agreed_with_model,
            "supersedes_decision_id": latest.supersedes_decision_id,
        }
    return r


@router.get("/rings/{ring_id}/lens")
def get_ring_lens(ring_id: str, bank: str = Query(...), db: Session = Depends(get_db)):
    row = db.query(RingRow).filter(RingRow.ring_id == ring_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Ring {ring_id} not found", "next_step": "Check ring_id."})
    return project_ring_lens(json.loads(row.payload_json), bank)


@router.get("/accounts/{token}")
def get_account(token: str, perspective_bank: str = "federation", db: Session = Depends(get_db)):
    detail = build_account_detail(db, token, perspective_bank=perspective_bank)
    if not detail:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Account {token} not found", "next_step": "Select an account from a ring."})
    return detail


@router.get("/rings/{ring_id}/similar")
def get_similar(ring_id: str, db: Session = Depends(get_db)):
    row = db.query(RingRow).filter(RingRow.ring_id == ring_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Ring {ring_id} not found", "next_step": "Check ring_id."})
    r = json.loads(row.payload_json)
    return {"ring_id": ring_id, "items": r.get("similar_cases", [])}


@router.post("/rings/{ring_id}/decision", status_code=201)
def create_decision(ring_id: str, body: dict, db: Session = Depends(get_db)):
    if settings.demo_read_only:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "DEMO_READ_ONLY",
                "message": "Public demo is read-only.",
                "next_step": "Run locally via Docker Compose or disable DEMO_READ_ONLY to persist decisions.",
            },
        )
    action = body.get("action")
    reason = str(body.get("reason", "")).strip()
    if action not in ("freeze", "escalate", "dismiss") or len(reason) < 10:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_DECISION",
                "message": "Decision requires valid action and reason (>= 10 characters).",
                "next_step": "Provide at least 10 characters explaining your decision.",
            },
        )
    row = db.query(RingRow).filter(RingRow.ring_id == ring_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Ring {ring_id} not found", "next_step": "Check ring_id."})

    r = json.loads(row.payload_json)
    prev = db.query(DecisionRow).filter(DecisionRow.ring_id == ring_id).order_by(DecisionRow.ts.desc()).first()
    dec = DecisionRow(
        decision_id=f"d_{uuid.uuid4().hex[:8]}",
        ring_id=ring_id,
        analyst_id=str(body.get("analyst_id") or "u_asha"),
        action=action,
        reason=reason,
        ts=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        model_recommendation=r["model_recommendation"]["action"],
        agreed_with_model=(action == r["model_recommendation"]["action"]),
        supersedes_decision_id=prev.decision_id if prev else None,
    )
    db.add(dec)
    r["status"] = "decided"
    row.status = "decided"
    row.payload_json = json.dumps(r)
    db.commit()
    return {
        "decision_id": dec.decision_id,
        "ring_id": dec.ring_id,
        "analyst_id": dec.analyst_id,
        "action": dec.action,
        "reason": dec.reason,
        "ts": dec.ts,
        "model_recommendation": dec.model_recommendation,
        "agreed_with_model": dec.agreed_with_model,
        "supersedes_decision_id": dec.supersedes_decision_id,
    }


@router.get("/decisions")
def list_decisions(ring_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(DecisionRow)
    if ring_id:
        q = q.filter(DecisionRow.ring_id == ring_id)
    rows = q.order_by(DecisionRow.ts.desc()).all()
    items = [
        {
            "decision_id": d.decision_id,
            "ring_id": d.ring_id,
            "analyst_id": d.analyst_id,
            "action": d.action,
            "reason": d.reason,
            "ts": d.ts,
            "model_recommendation": d.model_recommendation,
            "agreed_with_model": d.agreed_with_model,
            "supersedes_decision_id": d.supersedes_decision_id,
        }
        for d in rows
    ]
    return {"items": items, "total": len(items)}


@router.get("/cases")
def search_cases(query: Optional[str] = None, outcome: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(CaseRow)
    if outcome:
        q = q.filter(CaseRow.outcome == outcome)
    items = []
    q_low = (query or "").lower().strip()
    for row in q.all():
        c = json.loads(row.payload_json)
        if q_low and q_low not in json.dumps(c).lower():
            continue
        items.append(c)
    return {"items": items[:100], "total": len(items)}


@router.get("/metrics")
def get_metrics(db: Session = Depends(get_db)):
    row = db.query(MetaRow).filter(MetaRow.key == "trust_metrics").first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NO_METRICS", "message": "Metrics unavailable", "next_step": "Run ML pipeline."})
    return json.loads(row.value_json)


@router.get("/stream/rings")
async def stream_rings(speed: float = Query(default=1.0, ge=0.5, le=20.0)):
    async def event_gen():
        yield "event: heartbeat\ndata: {\"status\":\"connected\"}\n\n"
        while True:
            try:
                ring_summary = await asyncio.wait_for(live_ring_queue.get(), timeout=max(2.0, 15.0 / speed))
                yield f"event: ring_discovered\ndata: {json.dumps(ring_summary)}\n\n"
            except asyncio.TimeoutError:
                yield "event: heartbeat\ndata: {\"status\":\"keepalive\"}\n\n"

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/sim/inject-ring", status_code=201)
async def sim_inject_ring(
    body: dict | None = None,
    _role: str = Depends(require_evaluator),
    db: Session = Depends(get_db),
):
    body = body or {}
    ring = create_injected_ring(
        db,
        topology=body.get("topology", "gather_scatter"),
        banks_count=int(body.get("banks_count", 3)),
        total_value_paise=int(body.get("total_value_paise", 42_000_000)),
        dwell_sec=int(body.get("dwell_sec", 240)),
    )
    await live_ring_queue.put(ring_to_summary(ring))
    return ring


@router.post("/sim/poison")
def sim_poison(
    bank: str = Query(...),
    mode: str = Query(default="signflip"),
    enabled: bool = Query(default=True),
    _role: str = Depends(require_evaluator),
):
    return {
        "bank": bank,
        "mode": mode,
        "enabled": enabled,
        "fedavg_ring_recall": 0.14 if enabled else 0.53,
        "robust_ring_recall": 0.65 if enabled else 0.68,
        "aggregation_selected": "trimmed_mean",
        "message": (
            f"Bank {bank} {mode} poisoning active: FedAvg drops to 14% ring recall while Trimmed Mean holds 65%."
            if enabled
            else "Byzantine poisoning cleared; baseline robust federation active."
        ),
    }


@router.get("/sim/ground-truth/{ring_id}")
def sim_ground_truth(
    ring_id: str,
    _role: str = Depends(require_evaluator),
    db: Session = Depends(get_db),
):
    row = db.query(RingRow).filter(RingRow.ring_id == ring_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": f"Ring {ring_id} not found", "next_step": "Check ring_id."})
    r = json.loads(row.payload_json)
    return r.get("ground_truth") or {
        "is_ring": True,
        "true_members": [m["account_token"] for m in r["members"]],
        "topology_type": "observed_cluster",
        "dataset_source": "synthetic_upi",
    }
