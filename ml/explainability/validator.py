from __future__ import annotations

import re
from typing import Set


def _allowed_numbers_for_reason(reason: dict, ring: dict) -> Set[float]:
    allowed: Set[float] = {
        float(len(ring["members"])),
        float(len(ring["banks"])),
        float(ring["ring_risk"]),
    }
    for k, v in reason.get("evidence", {}).items():
        if isinstance(v, (int, float)):
            fv = float(v)
            allowed.add(round(fv, 4))
            allowed.add(round(fv * 100.0, 2))
            if "paise" in k:
                allowed.add(round(fv / 100.0, 2))
                allowed.add(round(fv / 10_000_000.0, 2))
                allowed.add(round(fv / 100_000.0, 2))
            if "sec" in k:
                allowed.add(float(max(1, int(fv // 60))))
                allowed.add(round(fv / 60.0, 1))
    return allowed


def validate_narrative(narrative: dict, ring: dict) -> bool:
    """Reject any LLM sentence with missing cites, invented numbers, or out-of-ring entities."""
    reasons_by_id = {r["reason_id"]: r for r in ring.get("reasons", [])}
    valid_nodes = {m["account_token"] for m in ring.get("members", [])}
    valid_banks = set(ring.get("banks", []))

    sentences = narrative.get("sentences", [])
    if not sentences:
        return False

    for item in sentences:
        cites = item.get("cites", [])
        sent = item.get("sentence", "")
        if not cites or not sent:
            return False
        allowed_nums: Set[float] = set()
        for cid in cites:
            if cid not in reasons_by_id:
                return False
            allowed_nums |= _allowed_numbers_for_reason(reasons_by_id[cid], ring)

        # Reject any invented numbers (supports ₹10.45L, 94%, etc., ignoring IDs like acc_12)
        for num_str in re.findall(r"(?<![A-Za-z0-9_])\d+(?:\.\d+)?", sent):
            val = float(num_str)
            if not any(abs(val - a) <= 0.05 for a in allowed_nums):
                return False

        # Reject out-of-ring account tokens or bank codes
        for tok in re.findall(r"\bacc_[a-zA-Z0-9_]+\b", sent):
            if tok not in valid_nodes:
                return False
        for bcode in re.findall(r"\bBank ([A-F])\b", sent):
            if bcode not in valid_banks:
                return False

    return True
