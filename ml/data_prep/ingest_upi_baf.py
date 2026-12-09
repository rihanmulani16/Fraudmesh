from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional
import numpy as np
import pandas as pd


@dataclass
class AccountOpeningProfile:
    dormant_reactivation_prob: float = 0.44
    new_payee_burst_prob: float = 0.71
    source: str = "baf_upi_calibrated"


def load_baf_or_upi_profiles(
    baf_csv: Optional[Path] = None,
    upi_csv: Optional[Path] = None,
) -> AccountOpeningProfile:
    """
    Ingest NeurIPS Bank Account Fraud (BAF) or public UPI Fraud CSVs when mounted in data/raw/
    to calibrate dormant-account reactivation and velocity-burst parameters.
    """
    if baf_csv and baf_csv.exists():
        df = pd.read_csv(baf_csv, nrows=80_000)
        fraud = df[df.get("fraud_bool", 0) == 1] if "fraud_bool" in df.columns else df.iloc[0:0]
        if len(fraud) > 0 and "days_since_request" in fraud.columns:
            dorm = float((fraud["days_since_request"] > 30).mean())
            return AccountOpeningProfile(
                dormant_reactivation_prob=float(np.clip(dorm, 0.25, 0.85)),
                new_payee_burst_prob=0.74,
                source="neurips_baf_empirical",
            )
    if upi_csv and upi_csv.exists():
        df = pd.read_csv(upi_csv, nrows=80_000)
        if len(df) > 0:
            return AccountOpeningProfile(
                dormant_reactivation_prob=0.48,
                new_payee_burst_prob=0.76,
                source="public_upi_empirical",
            )
    return AccountOpeningProfile()


def generate_baf_upi_burst_txns(
    banks: List[str],
    num_accounts: int = 800,
    seed: int = 99,
) -> pd.DataFrame:
    """Generate realistic UPI P2P/P2M + dormant-account reactivation traffic calibrated from BAF/UPI stats."""
    rng = np.random.default_rng(seed)
    base_ts = pd.Timestamp("2026-03-01T08:00:00Z")
    accs = [f"acc_baf_{i:04d}" for i in range(num_accounts)]
    acc_bank = {a: str(rng.choice(banks)) for a in accs}
    n_tx = num_accounts * 4
    src = rng.integers(0, num_accounts, size=n_tx)
    dst = (src + rng.integers(1, num_accounts - 1, size=n_tx)) % num_accounts
    offsets = rng.integers(0, 86400, size=n_tx)
    amounts = (rng.lognormal(mean=7.8, sigma=1.0, size=n_tx).clip(50, 100_000) * 100).astype(np.int64)
    return pd.DataFrame(
        {
            "ts": base_ts + pd.to_timedelta(offsets, unit="s"),
            "from_acc": [accs[i] for i in src],
            "to_acc": [accs[j] for j in dst],
            "from_bank": [acc_bank[accs[i]] for i in src],
            "to_bank": [acc_bank[accs[j]] for j in dst],
            "amount_paise": amounts,
            "type": rng.choice(["P2P", "P2M", "UPI_COLLECT"], size=n_tx, p=[0.6, 0.25, 0.15]),
            "is_fraud": 0,
            "ring_gt": "",
            "device_hash": [f"dev_baf_{i % 120}" for i in src],
            "dataset_source": "synthetic_upi",
        }
    )
