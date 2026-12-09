from __future__ import annotations

from typing import List
import faiss
import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize


def generate_closed_cases(num_cases: int = 220, seed: int = 42) -> List[dict]:
    """Generate 220 historical investigation cases (confirmed mules + false positives)."""
    rng = np.random.default_rng(seed)
    cases: List[dict] = []
    outcomes = ["confirmed_mule"] * 120 + ["false_positive"] * 80 + ["escalated_pending"] * 20
    rng.shuffle(outcomes)

    shapes = [
        ("entry -> 2 parallel relays -> cash-out across 3 banks", ["RAPID_PASS_THROUGH", "AMOUNT_SPLITTING", "SHARED_DEVICE_CROSS_BANK"]),
        ("linear 4-hop chain across 3 banks", ["RAPID_PASS_THROUGH", "CASH_OUT_TERMINAL"]),
        ("fan-in collector -> single branch -> merchant payout", ["FAN_IN_FAN_OUT", "NEW_PAYEE_BURST"]),
        ("legitimate festival/wedding split across family accounts", ["AMOUNT_SPLITTING", "ROUND_AMOUNT"]),
    ]

    for i in range(num_cases):
        outcome = outcomes[i % len(outcomes)]
        if outcome == "false_positive":
            shape, reasons = shapes[3]
            note = "Verified family/SME split payment; KYC confirmed benign counterparties."
            banks = sorted(list(rng.choice(["A", "B", "C", "D"], size=int(rng.integers(1, 3)), replace=False)))
        else:
            shape, reasons = shapes[i % 3]
            note = f"Confirmed multi-bank layering ring with rapid {int(rng.integers(2, 12))} min pass-through before cash-out."
            banks = sorted(list(rng.choice(["A", "B", "C", "D"], size=int(rng.integers(2, 4)), replace=False)))

        m_cnt = int(rng.integers(3, 8))
        val = int(rng.integers(150_000, 900_000)) * 100
        dwell = int(rng.integers(120, 900)) if outcome != "false_positive" else int(rng.integers(1800, 7200))
        nodes = [
            {
                "id": f"acc_c_{i}_{m}",
                "bank": banks[m % len(banks)],
                "role": "entry" if m == 0 else ("cash_out" if m == m_cnt - 1 else "relay"),
                "risk": round(float(rng.uniform(0.65, 0.96) if outcome != "false_positive" else rng.uniform(0.35, 0.65)), 2),
            }
            for m in range(m_cnt)
        ]
        edges = [
            {
                "from": nodes[m]["id"],
                "to": nodes[m + 1]["id"],
                "total_paise": val // max(1, m_cnt - 1),
                "suspicious": outcome != "false_positive",
            }
            for m in range(m_cnt - 1)
        ]
        cases.append(
            {
                "case_id": f"C-{i + 1:04d}",
                "outcome": outcome,
                "banks": banks,
                "member_count": m_cnt,
                "total_value_paise": val,
                "median_dwell_sec": dwell,
                "shape_signature": shape,
                "matched_reasons": reasons,
                "analyst_note": note,
                "closed_ts": f"2026-02-{(i % 27) + 1:02d}T12:{(i * 7) % 60:02d}:00Z",
                "ring_snapshot": {"nodes": nodes, "edges": edges},
            }
        )
    return cases


class CaseRAGIndex:
    """FAISS inner-product similarity index over historical closed investigation cases."""

    def __init__(self, cases: List[dict], dim: int = 48) -> None:
        self.cases = list(cases)
        self.dim = dim
        texts = [self._render(c) for c in self.cases]
        self.vectorizer = TfidfVectorizer(max_features=512, ngram_range=(1, 2))
        tfidf = self.vectorizer.fit_transform(texts)
        n_comp = min(dim, max(2, tfidf.shape[1] - 1), max(2, tfidf.shape[0] - 1))
        self.svd = TruncatedSVD(n_components=n_comp, random_state=42)
        vecs = normalize(self.svd.fit_transform(tfidf)).astype(np.float32)
        self.index = faiss.IndexFlatIP(vecs.shape[1])
        self.index.add(vecs)

    @staticmethod
    def _render(item: dict) -> str:
        reasons = " ".join(item.get("matched_reasons", [r["type"] for r in item.get("reasons", [])]))
        banks = " ".join(item.get("banks", []))
        shape = item.get("shape_signature", item.get("summary", ""))
        note = item.get("analyst_note", "")
        return f"{shape} banks:{banks} {reasons} {note}"

    def query_ring(self, ring: dict, top_k: int = 3) -> List[dict]:
        q_text = self._render(ring)
        q_vec = normalize(self.svd.transform(self.vectorizer.transform([q_text]))).astype(np.float32)
        scores, idxs = self.index.search(q_vec, min(top_k, len(self.cases)))
        results: List[dict] = []
        for sc, idx in zip(scores[0], idxs[0]):
            if idx < 0:
                continue
            c = self.cases[int(idx)]
            results.append(
                {
                    "case_id": c["case_id"],
                    "similarity": round(float(max(0.0, min(0.99, (sc + 1.0) / 2.0))), 3),
                    "outcome": c["outcome"],
                    "matched": [f"{len(c['banks'])} banks", c["shape_signature"].split(" ")[0], c["matched_reasons"][0]],
                    "analyst_note": c["analyst_note"],
                }
            )
        return results
