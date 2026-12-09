from __future__ import annotations

from datetime import datetime
import json
from sqlalchemy.orm import Session

from api.app.config import settings
from api.app.db import CaseRow, MetaRow, RingRow


def _duration_sec(window: dict) -> int:
    t0 = datetime.fromisoformat(window["start"].replace("Z", "+00:00"))
    t1 = datetime.fromisoformat(window["end"].replace("Z", "+00:00"))
    return max(60, int((t1 - t0).total_seconds()))


def seed_database_if_empty(db: Session) -> None:
    metrics_file = settings.data_dir / "metrics.json"
    rings_file = settings.data_dir / "rings.json"
    cases_file = settings.data_dir / "cases.json"

    if metrics_file.exists():
        new_metrics = json.loads(metrics_file.read_text(encoding="utf-8"))
    else:
        new_metrics = json.loads((settings.sample_dir / "metrics.sample.json").read_text(encoding="utf-8"))

    existing_meta = db.query(MetaRow).filter(MetaRow.key == "trust_metrics").first()
    if db.query(RingRow).count() > 0 and existing_meta:
        old_ts = json.loads(existing_meta.value_json).get("generated_at")
        if old_ts == new_metrics.get("generated_at"):
            return
        # Refresh rings/cases when newer ML pipeline export is detected
        db.query(RingRow).delete()
        db.query(CaseRow).delete()
        db.commit()

    if rings_file.exists():
        rings = json.loads(rings_file.read_text(encoding="utf-8"))
    else:
        rings = [json.loads((settings.sample_dir / "ring.sample.json").read_text(encoding="utf-8"))]

    for r in rings:
        db.add(
            RingRow(
                ring_id=r["ring_id"],
                status=r["status"],
                ring_risk=int(r["ring_risk"]),
                is_cross_bank=bool(r["is_cross_bank"]),
                banks_json=json.dumps(r["banks"]),
                total_value_paise=int(r["risk_components"]["total_value_paise"]),
                duration_sec=_duration_sec(r["window"]),
                summary=r["summary"],
                payload_json=json.dumps(r),
            )
        )

    if cases_file.exists():
        cases = json.loads(cases_file.read_text(encoding="utf-8"))
    else:
        cases = [json.loads((settings.sample_dir / "case.sample.json").read_text(encoding="utf-8"))]

    for c in cases:
        db.add(CaseRow(case_id=c["case_id"], outcome=c["outcome"], payload_json=json.dumps(c)))

    db.merge(MetaRow(key="trust_metrics", value_json=json.dumps(new_metrics)))
    db.commit()
