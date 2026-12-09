from __future__ import annotations

from typing import Dict, List, Tuple
import numpy as np
import pandas as pd

from ml.data_prep.ingest_ieee_profiles import DeviceProfileStats


def inject_cross_bank_mule_rings(
    banks: List[str],
    num_rings: int = 36,
    seed: int = 42,
    device_stats: DeviceProfileStats | None = None,
    start_time: pd.Timestamp | None = None,
) -> Tuple[pd.DataFrame, Dict[str, dict]]:
    """Plant labeled ground-truth multi-bank mule rings (chain, fan_out, gather_scatter, cycle)."""
    rng = np.random.default_rng(seed)
    stats = device_stats or DeviceProfileStats()
    base_ts = start_time or pd.Timestamp("2026-03-02T06:00:00Z")
    topologies = ["chain", "fan_out", "gather_scatter", "cycle"]
    rows: list[dict] = []
    ground_truth: Dict[str, dict] = {}

    for idx in range(num_rings):
        ring_id = f"GT-{idx + 1:04d}"
        topo = topologies[idx % len(topologies)]
        n_banks = 1 if idx % 6 == 0 else (2 if idx % 3 == 0 else min(len(banks), 3))
        chosen_banks = list(rng.choice(banks, size=n_banks, replace=False))
        ring_size = 4 if topo in ("chain", "cycle") else int(rng.integers(5, 8))
        members = [f"acc_gt_{idx:03d}_{m:02d}" for m in range(ring_size)]
        member_banks = [chosen_banks[m % len(chosen_banks)] for m in range(ring_size)]
        shared_dev = f"dev_ring_{idx:04d}"
        t_cur = base_ts + pd.Timedelta(minutes=int(idx * 25))
        init_amount = int(rng.integers(150_000, 600_000)) * 100  # Rs 1.5L - 6L in paise

        def add_hop(u: int, v: int, amt: int, ch: str, dt_sec: int) -> None:
            nonlocal t_cur
            t_cur = t_cur + pd.Timedelta(seconds=dt_sec)
            use_shared = rng.random() < stats.fraud_shared_device_prob
            rows.append(
                {
                    "ts": t_cur,
                    "from_acc": members[u],
                    "to_acc": members[v],
                    "from_bank": member_banks[u],
                    "to_bank": member_banks[v],
                    "amount_paise": int(max(10_000, amt)),
                    "type": ch,
                    "is_fraud": 1,
                    "ring_gt": ring_id,
                    "device_hash": shared_dev if use_shared else f"dev_{members[u][-6:]}",
                    "dataset_source": "synthetic_upi",
                }
            )

        if topo == "chain":
            amt = init_amount
            for m in range(ring_size - 1):
                amt = int(amt * rng.uniform(0.92, 0.98))
                ch = "CASH_OUT" if m == ring_size - 2 else "P2P"
                add_hop(m, m + 1, amt, ch, int(rng.integers(90, 360)))
        elif topo == "fan_out":
            splits = ring_size - 2
            per = init_amount // max(1, splits)
            for m in range(1, ring_size - 1):
                add_hop(0, m, per, "P2P", int(rng.integers(60, 240)))
            for m in range(1, ring_size - 1):
                add_hop(m, ring_size - 1, int(per * 0.96), "CASH_OUT", int(rng.integers(120, 360)))
        elif topo == "gather_scatter":
            mid = ring_size // 2
            for m in range(mid):
                add_hop(m, mid, init_amount // max(1, mid), "P2P", int(rng.integers(90, 300)))
            for m in range(mid + 1, ring_size):
                add_hop(mid, m, int(init_amount * 0.94) // max(1, ring_size - mid - 1), "TRANSFER", int(rng.integers(90, 280)))
        else:  # cycle
            amt = init_amount
            for m in range(ring_size):
                amt = int(amt * 0.95)
                add_hop(m, (m + 1) % ring_size, amt, "P2P", int(rng.integers(120, 300)))

        ground_truth[ring_id] = {
            "is_ring": True,
            "true_members": members,
            "topology_type": topo,
            "banks_spanned": len(set(member_banks)),
            "dataset_source": "synthetic_upi",
        }

    return pd.DataFrame(rows), ground_truth
