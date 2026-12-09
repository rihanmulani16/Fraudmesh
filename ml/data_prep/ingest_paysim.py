from __future__ import annotations

from pathlib import Path
from typing import Dict, List
import hashlib
import numpy as np
import pandas as pd

PAYSIM_TYPE_MAP = {
    "TRANSFER": "TRANSFER",
    "CASH_OUT": "CASH_OUT",
    "PAYMENT": "P2M",
    "DEBIT": "P2P",
    "CASH_IN": "UPI_COLLECT",
}


def assign_dirichlet_banks(accounts: np.ndarray, fraud_flags: np.ndarray, banks: List[str], alpha: float = 0.5, seed: int = 42) -> Dict[str, str]:
    rng = np.random.default_rng(seed)
    probs_pos = rng.dirichlet([alpha] * len(banks))
    probs_neg = rng.dirichlet([max(alpha * 2.0, 1.0)] * len(banks))
    mapping: Dict[str, str] = {}
    for acc, is_pos in zip(accounts, fraud_flags):
        p = probs_pos if is_pos else probs_neg
        mapping[str(acc)] = str(rng.choice(banks, p=p))
    return mapping


def load_paysim(csv_path: Path, banks: List[str], alpha: float = 0.5, seed: int = 42, max_rows: int = 250_000) -> pd.DataFrame:
    """Ingest PaySim CSV with Dirichlet non-IID bank split matching survey prototype."""
    df = pd.read_csv(csv_path, nrows=max_rows)
    df["from_acc"] = "acc_" + df["nameOrig"].astype(str).apply(lambda s: hashlib.sha256(s.encode()).hexdigest()[:10])
    df["to_acc"] = "acc_" + df["nameDest"].astype(str).apply(lambda s: hashlib.sha256(s.encode()).hexdigest()[:10])
    unique_accs = pd.unique(df[["from_acc", "to_acc"]].values.ravel("K"))
    fraud_map = df.groupby("from_acc")["isFraud"].max().to_dict()
    flags = np.array([fraud_map.get(a, 0) for a in unique_accs])
    bank_map = assign_dirichlet_banks(unique_accs, flags, banks, alpha=alpha, seed=seed)

    base_ts = pd.Timestamp("2026-03-01T00:00:00Z")
    df["ts"] = base_ts + pd.to_timedelta(df["step"].astype(int), unit="h")
    df["from_bank"] = df["from_acc"].map(bank_map)
    df["to_bank"] = df["to_acc"].map(bank_map)
    df["amount_paise"] = (pd.to_numeric(df["amount"], errors="coerce").fillna(10.0) * 100).astype(np.int64).clip(lower=100)
    df["type"] = df["type"].map(PAYSIM_TYPE_MAP).fillna("P2P")
    df["is_fraud"] = df["isFraud"].astype(int)
    df["ring_gt"] = ""
    df["device_hash"] = "dev_" + df["from_acc"].str[-6:]
    df["dataset_source"] = "paysim"
    return df[
        ["ts", "from_acc", "to_acc", "from_bank", "to_bank", "amount_paise", "type", "is_fraud", "ring_gt", "device_hash", "dataset_source"]
    ].reset_index(drop=True)
