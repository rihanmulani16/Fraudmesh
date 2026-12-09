from __future__ import annotations

from typing import List


def build_template_narrative(ring: dict) -> dict:
    """Deterministic zero-hallucination narrative built strictly from ring.reasons."""
    sentences: List[dict] = []
    for r in ring.get("reasons", [])[:3]:
        sentences.append({"sentence": r["text"], "cites": [r["reason_id"]]})
    if not sentences:
        sentences.append({"sentence": ring["summary"], "cites": ["rs_1"]})
    text = " ".join(s["sentence"] for s in sentences)
    return {
        "text": text,
        "sentences": sentences,
        "source": "template",
        "model_id": None,
        "validated_at": ring["window"]["end"],
    }
