from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import random
from typing import Dict, List
import networkx as nx
from sqlalchemy.orm import Session

from api.app.db import RingRow


def ring_to_summary(r: dict) -> dict:
    t0 = datetime.fromisoformat(r["window"]["start"].replace("Z", "+00:00"))
    t1 = datetime.fromisoformat(r["window"]["end"].replace("Z", "+00:00"))
    return {
        "ring_id": r["ring_id"],
        "status": r["status"],
        "window": r["window"],
        "ring_risk": r["ring_risk"],
        "member_count": len(r["members"]),
        "banks": r["banks"],
        "is_cross_bank": r["is_cross_bank"],
        "total_value_paise": r["risk_components"]["total_value_paise"],
        "duration_sec": max(60, int((t1 - t0).total_seconds())),
        "summary": r["summary"],
        "model_recommendation": r["model_recommendation"],
    }


def project_ring_lens(ring: dict, bank: str) -> dict:
    """Project ring into single-bank privacy-faithful view or full federation view."""
    if bank == "federation":
        g = nx.Graph()
        for m in ring["members"]:
            g.add_node(m["account_token"])
        for e in ring["edges"]:
            g.add_edge(e["from"], e["to"])
        comps = max(1, nx.number_connected_components(g))
        return {
            "ring_id": ring["ring_id"],
            "perspective_bank": "federation",
            "is_federated_view": True,
            "privacy_notice": "Simulation: full cross-bank ring view (not visible to any single institution).",
            "fragmented_components_count": comps,
            "banner_message": f"Federation view connects all {len(ring['members'])} accounts across {len(ring['banks'])} banks into {comps} unified ring.",
            "visible_members": ring["members"],
            "external_stubs": [],
            "visible_edges": ring["edges"],
            "hidden_cross_bank_edges_count": 0,
        }

    members_by_tok = {m["account_token"]: m for m in ring["members"]}
    visible_members = []
    for m in ring["members"]:
        if m["bank"] == bank:
            copy_m = dict(m)
            copy_m["risk"] = m["local_risk"]
            copy_m["federation_flags"] = []
            visible_members.append(copy_m)

    local_tokens = {m["account_token"] for m in visible_members}
    visible_edges = []
    ext_tokens = set()
    hidden_count = 0
    for e in ring["edges"]:
        u_in = e["from"] in local_tokens
        v_in = e["to"] in local_tokens
        if u_in or v_in:
            visible_edges.append(e)
            if not u_in:
                ext_tokens.add(e["from"])
            if not v_in:
                ext_tokens.add(e["to"])
        else:
            hidden_count += 1

    external_stubs = []
    for tok in sorted(ext_tokens):
        em = members_by_tok[tok]
        in_agg = sum(e["total_paise"] for e in visible_edges if e["to"] == tok)
        out_agg = sum(e["total_paise"] for e in visible_edges if e["from"] == tok)
        external_stubs.append(
            {
                "account_token": tok,
                "bank": em["bank"],
                "risk": em["risk"],
                "role_guess": em["role"],
                "aggregate_in_paise": in_agg,
                "aggregate_out_paise": out_agg,
                "privacy_redacted": True,
            }
        )

    g_vis = nx.Graph()
    for tok in local_tokens | ext_tokens:
        g_vis.add_node(tok)
    for e in visible_edges:
        g_vis.add_edge(e["from"], e["to"])
    comps = max(1, nx.number_connected_components(g_vis)) if g_vis.number_of_nodes() > 0 else 1

    return {
        "ring_id": ring["ring_id"],
        "perspective_bank": bank,
        "is_federated_view": False,
        "privacy_notice": f"Bank {bank} local perspective: external accounts shown as pseudonymous tokens with aggregate flows only.",
        "fragmented_components_count": comps,
        "banner_message": f"From Bank {bank} alone this looks like {len(visible_edges)} isolated transfer(s) across {comps} disconnected fragment(s); {hidden_count} cross-bank edge(s) are invisible.",
        "visible_members": visible_members,
        "external_stubs": external_stubs,
        "visible_edges": visible_edges,
        "hidden_cross_bank_edges_count": hidden_count,
    }


def build_account_detail(db: Session, token: str, perspective_bank: str = "federation") -> dict | None:
    rows = db.query(RingRow).all()
    found_member = None
    ring_ids: List[str] = []
    txns: List[dict] = []
    reasons: List[dict] = []
    neighbors_map: Dict[str, dict] = {}
    member_bank_map: Dict[str, dict] = {}

    for row in rows:
        r = json.loads(row.payload_json)
        for m in r["members"]:
            member_bank_map[m["account_token"]] = m
        match = next((m for m in r["members"] if m["account_token"] == token), None)
        if not match:
            continue
        found_member = match
        ring_ids.append(r["ring_id"])
        for rs in r["reasons"]:
            if token in rs.get("node_ids", []) or len(reasons) < 2:
                reasons.append(rs)
        for t in r["transactions"]:
            if t["from"] == token or t["to"] == token:
                txns.append(t)
        for e in r["edges"]:
            if e["from"] == token or e["to"] == token:
                other = e["to"] if e["from"] == token else e["from"]
                direction = "outbound" if e["from"] == token else "inbound"
                om = member_bank_map.get(other, {"bank": "A", "risk": 0.5})
                neighbors_map[other] = {
                    "account_token": other,
                    "bank": om["bank"],
                    "risk": om["risk"],
                    "direction": direction,
                    "total_paise": e["total_paise"],
                    "txn_count": e["txn_count"],
                    "is_cross_bank": om["bank"] != match["bank"],
                }

    if not found_member:
        return None

    redacted = perspective_bank != "federation" and found_member["bank"] != perspective_bank
    feat_attrs = (
        []
        if redacted
        else [
            {"feature_name": "flow_through_ratio", "value": round(found_member["out_paise"] / max(1, found_member["in_paise"]), 3), "shap_value": 0.34},
            {"feature_name": "median_dwell_sec", "value": float(found_member["median_dwell_sec"]), "shap_value": 0.27},
            {"feature_name": "cross_bank_edge_ratio", "value": 1.0 if any(n["is_cross_bank"] for n in neighbors_map.values()) else 0.0, "shap_value": 0.19},
        ]
    )

    return {
        "account_token": found_member["account_token"],
        "bank": found_member["bank"],
        "role": found_member["role"],
        "risk": found_member["risk"],
        "local_risk": found_member["local_risk"],
        "in_paise": found_member["in_paise"],
        "out_paise": found_member["out_paise"],
        "median_dwell_sec": found_member["median_dwell_sec"],
        "first_seen": found_member["first_seen"],
        "federation_flags": [] if redacted else found_member["federation_flags"],
        "privacy_redacted": redacted,
        "ring_ids": ring_ids,
        "reasons": reasons[:4],
        "feature_attributions": feat_attrs,
        "transactions": [] if redacted else txns[:20],
        "neighbors": list(neighbors_map.values()),
    }


def create_injected_ring(
    db: Session,
    topology: str = "gather_scatter",
    banks_count: int = 3,
    total_value_paise: int = 42_000_000,
    dwell_sec: int = 240,
) -> dict:
    existing_count = db.query(RingRow).count()
    ring_num = 9000 + existing_count + 1
    ring_id = f"R-{ring_num:04d}"
    banks = ["A", "B", "C", "D", "E", "F"][: max(2, min(6, banks_count))]
    t0 = datetime.now(timezone.utc) - timedelta(minutes=25)
    members = []
    roles = ["entry", "branch", "relay", "relay", "cash_out"]
    for i, role in enumerate(roles):
        members.append(
            {
                "account_token": f"acc_sim_{ring_num}_{i}",
                "bank": banks[i % len(banks)],
                "role": role,
                "risk": round(random.uniform(0.84, 0.96), 3),
                "local_risk": round(random.uniform(0.32, 0.54), 3),
                "in_paise": total_value_paise if i in (0, 4) else total_value_paise // 2,
                "out_paise": int(total_value_paise * 0.96) if i in (0, 4) else int((total_value_paise // 2) * 0.96),
                "median_dwell_sec": dwell_sec,
                "first_seen": (t0 + timedelta(minutes=i * 4)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "federation_flags": [f"SHARED_DEVICE_CROSS_BANK:Bank {banks[1]}"] if i in (0, 2) else [],
            }
        )

    pairs = [(0, 1), (1, 2), (1, 3), (2, 4), (3, 4)]
    edges, txns = [], []
    for idx, (u, v) in enumerate(pairs, start=1):
        eid = f"e_sim_{ring_num}_{idx}"
        amt = total_value_paise if u == 0 else total_value_paise // 2
        edges.append(
            {
                "edge_id": eid,
                "from": members[u]["account_token"],
                "to": members[v]["account_token"],
                "total_paise": amt,
                "txn_count": 1,
                "suspicious": True,
                "is_cross_bank": members[u]["bank"] != members[v]["bank"],
                "reason_ids": ["rs_1", "rs_2"],
            }
        )
        txns.append(
            {
                "txn_id": f"t_sim_{ring_num}_{idx}",
                "edge_id": eid,
                "ts": (t0 + timedelta(minutes=idx * 4)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "from": members[u]["account_token"],
                "to": members[v]["account_token"],
                "amount_paise": amt,
                "type": "CASH_OUT" if v == 4 else "P2P",
                "flagged": True,
                "flag_reasons": ["RAPID_PASS_THROUGH", "AMOUNT_SPLITTING"],
            }
        )

    t_end = (t0 + timedelta(minutes=22)).strftime("%Y-%m-%dT%H:%M:%SZ")
    val_l = total_value_paise / 10_000_000.0
    ring_obj = {
        "ring_id": ring_id,
        "status": "new",
        "window": {"start": t0.strftime("%Y-%m-%dT%H:%M:%SZ"), "end": t_end},
        "ring_risk": 91,
        "risk_components": {
            "top3_account_risk": 0.93,
            "pass_through_ratio": 0.96,
            "total_value_paise": total_value_paise,
            "banks_spanned": len(banks),
            "structural_score": 0.84,
            "federation_signals": 2,
            "weights_version": "v1-handset",
        },
        "summary": f"{len(members)} accounts across {len(banks)} banks passed ₹{val_l:.1f}L onward within 22 minutes ({topology}).",
        "narrative": {
            "text": f"Entry account passed 96% of inflow within {max(1, dwell_sec // 60)} minutes across {len(banks)} banks. Shared device fingerprint links Bank {banks[0]} and Bank {banks[1]}.",
            "sentences": [
                {
                    "sentence": f"Entry account passed 96% of inflow within {max(1, dwell_sec // 60)} minutes across {len(banks)} banks.",
                    "cites": ["rs_1"],
                },
                {
                    "sentence": f"Shared device fingerprint links Bank {banks[0]} and Bank {banks[1]}.",
                    "cites": ["rs_2"],
                },
            ],
            "source": "template",
            "model_id": None,
            "validated_at": t_end,
        },
        "banks": banks,
        "is_cross_bank": len(banks) >= 2,
        "members": members,
        "edges": edges,
        "transactions": txns,
        "reasons": [
            {
                "reason_id": "rs_1",
                "type": "RAPID_PASS_THROUGH",
                "weight": 0.56,
                "text": f"96% of inflow left within {max(1, dwell_sec // 60)} minutes across {len(members)} accounts.",
                "evidence": {"ratio": 0.96, "median_dwell_sec": dwell_sec, "accounts": len(members)},
                "node_ids": [m["account_token"] for m in members],
                "edge_ids": [e["edge_id"] for e in edges],
                "txn_ids": [t["txn_id"] for t in txns],
                "attribution_source": "hybrid",
            },
            {
                "reason_id": "rs_2",
                "type": "SHARED_DEVICE_CROSS_BANK",
                "weight": 0.44,
                "text": f"Salted device hash matched across {len(banks)} banks.",
                "evidence": {"banks_spanned": len(banks)},
                "node_ids": [members[0]["account_token"], members[2]["account_token"]],
                "edge_ids": [edges[1]["edge_id"]],
                "txn_ids": [txns[1]["txn_id"]],
                "attribution_source": "rule_engine",
            },
        ],
        "model_recommendation": {"action": "escalate", "confidence": 0.91},
        "similar_cases": [],
        "latest_decision": None,
        "ground_truth": {
            "is_ring": True,
            "true_members": [m["account_token"] for m in members],
            "topology_type": topology,
            "dataset_source": "synthetic_upi",
        },
    }

    db.add(
        RingRow(
            ring_id=ring_id,
            status="new",
            ring_risk=91,
            is_cross_bank=True,
            banks_json=json.dumps(banks),
            total_value_paise=total_value_paise,
            duration_sec=1320,
            summary=ring_obj["summary"],
            payload_json=json.dumps(ring_obj),
        )
    )
    db.commit()
    return ring_obj
