from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Optional
import numpy as np
import pandas as pd


@dataclass
class DeviceProfileStats:
    fraud_shared_device_prob: float = 0.62
    benign_shared_device_prob: float = 0.03
    fraud_mobile_share: float = 0.78
    source: str = "calibrated_defaults"


def load_ieee_device_profiles(
    txn_csv: Optional[Path] = None,
    id_csv: Optional[Path] = None,
) -> DeviceProfileStats:
    """Extract empirical device sharing & mobile distributions from IEEE-CIS (never builds raw A2A edges)."""
    if txn_csv and id_csv and txn_csv.exists() and id_csv.exists():
        tx = pd.read_csv(txn_csv, usecols=["TransactionID", "isFraud"], nrows=100_000)
        ident = pd.read_csv(id_csv, usecols=["TransactionID", "DeviceType", "DeviceInfo"], nrows=100_000)
        merged = tx.merge(ident, on="TransactionID", how="inner")
        if len(merged) > 0:
            fraud = merged[merged["isFraud"] == 1]
            benign = merged[merged["isFraud"] == 0]
            dev_counts = merged["DeviceInfo"].value_counts()
            shared_devs = set(dev_counts[dev_counts >= 3].index)
            f_shared = float(fraud["DeviceInfo"].isin(shared_devs).mean()) if len(fraud) else 0.62
            b_shared = float(benign["DeviceInfo"].isin(shared_devs).mean()) if len(benign) else 0.03
            mobile_share = float((fraud["DeviceType"] == "mobile").mean()) if len(fraud) else 0.78
            return DeviceProfileStats(
                fraud_shared_device_prob=float(np.clip(f_shared, 0.3, 0.9)),
                benign_shared_device_prob=float(np.clip(b_shared, 0.01, 0.15)),
                fraud_mobile_share=float(np.clip(mobile_share, 0.4, 0.95)),
                source="ieee_cis_empirical",
            )
    return DeviceProfileStats()
