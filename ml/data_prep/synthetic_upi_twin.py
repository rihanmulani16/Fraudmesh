from __future__ import annotations

from typing import Dict, List, Tuple
import numpy as np
import pandas as pd

from ml.data_prep.ingest_ieee_profiles import DeviceProfileStats
from ml.data_prep.ring_injector import inject_cross_bank_mule_rings


def generate_synthetic_upi_twin(
    banks: List[str],
    num_accounts: int = 4000,
    num_benign_txns: int = 24000,
    num_rings: int = 36,
    dirichlet_alpha: float = 0.5,
    seed: int = 42,
    device_stats: DeviceProfileStats | None = None,
) -> Tuple[pd.DataFrame, Dict[str, dict]]:
    """Deterministic zero-credential Digital Twin UPI dataset with non-IID Dirichlet bank skew."""
    rng = np.random.default_rng(seed)
    stats = device_stats or DeviceProfileStats()
    accounts = [f"acc_u_{i:05d}" for i in range(num_accounts)]
    # Enforce realistic non-IID volume & fraud skew across banks
    bank_probs = rng.dirichlet([max(dirichlet_alpha * 3.0, 1.0)] * len(banks))
    acc_banks = {a: str(rng.choice(banks, p=bank_probs)) for a in accounts}

    base_ts = pd.Timestamp("2026-03-01T00:00:00Z")
    src_idx = rng.integers(0, num_accounts, size=num_benign_txns)
    dst_idx = (src_idx + rng.integers(1, num_accounts - 1, size=num_benign_txns)) % num_accounts
    offsets_sec = rng.integers(0, 86400 * 2, size=num_benign_txns)
    amounts_paise = (rng.lognormal(mean=7.5, sigma=1.1, size=num_benign_txns).clip(10, 150_000) * 100).astype(np.int64)
    channels = rng.choice(["P2P", "P2M", "TRANSFER", "UPI_COLLECT", "CASH_OUT"], size=num_benign_txns, p=[0.48, 0.28, 0.12, 0.08, 0.04])

    benign_df = pd.DataFrame(
        {
            "ts": base_ts + pd.to_timedelta(offsets_sec, unit="s"),
            "from_acc": [accounts[i] for i in src_idx],
            "to_acc": [accounts[j] for j in dst_idx],
            "from_bank": [acc_banks[accounts[i]] for i in src_idx],
            "to_bank": [acc_banks[accounts[j]] for j in dst_idx],
            "amount_paise": amounts_paise,
            "type": channels,
            "is_fraud": 0,
            "ring_gt": "",
            "device_hash": [
                f"dev_shared_{i % 20}" if rng.random() < stats.benign_shared_device_prob else f"dev_{accounts[i][-5:]}"
                for i in src_idx
            ],
            "dataset_source": "synthetic_upi",
        }
    )

    ring_df, ground_truth = inject_cross_bank_mule_rings(
        banks=banks,
        num_rings=num_rings,
        seed=seed + 1,
        device_stats=stats,
        start_time=pd.Timestamp("2026-03-02T06:00:00Z"),
    )
    full_df = pd.concat([benign_df, ring_df], ignore_index=True).sort_values("ts").reset_index(drop=True)
    return full_df, ground_truth
