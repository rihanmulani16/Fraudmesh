from __future__ import annotations

from pathlib import Path
from typing import List
import hashlib
import numpy as np
import pandas as pd

CHANNEL_MAP = {
    "Wire": "TRANSFER",
    "ACH": "P2P",
    "Cheque": "TRANSFER",
    "Cash": "CASH_OUT",
    "Credit Card": "P2M",
    "Reinvestment": "UPI_COLLECT",
    "Bitcoin": "P2P",
}


def load_ibm_aml(csv_path: Path, banks: List[str], max_rows: int = 250_000) -> pd.DataFrame:
    """Ingest IBM Transactions for AML (HI-Small_Trans.csv) into canonical FraudMesh transfer schema."""
    df = pd.read_csv(csv_path, nrows=max_rows)
    df = df.rename(
        columns={
            "Timestamp": "ts",
            "From Bank": "from_bank_raw",
            "Account": "from_acc_raw",
            "To Bank": "to_bank_raw",
            "Account.1": "to_acc_raw",
            "Amount Paid": "amount_paid",
            "Payment Format": "payment_format",
            "Is Laundering": "is_fraud",
        }
    )
    df["ts"] = pd.to_datetime(df["ts"], utc=True, errors="coerce").fillna(
        pd.Timestamp("2026-03-01T00:00:00Z")
    )
    n_banks = len(banks)
    df["from_bank"] = df["from_bank_raw"].astype(str).apply(
        lambda b: banks[int(hashlib.sha256(b.encode()).hexdigest(), 16) % n_banks]
    )
    df["to_bank"] = df["to_bank_raw"].astype(str).apply(
        lambda b: banks[int(hashlib.sha256(b.encode()).hexdigest(), 16) % n_banks]
    )
    df["from_acc"] = "acc_" + df["from_acc_raw"].astype(str).apply(
        lambda s: hashlib.sha256(s.encode()).hexdigest()[:10]
    )
    df["to_acc"] = "acc_" + df["to_acc_raw"].astype(str).apply(
        lambda s: hashlib.sha256(s.encode()).hexdigest()[:10]
    )
    df["amount_paise"] = (pd.to_numeric(df["amount_paid"], errors="coerce").fillna(10.0) * 100).astype(np.int64).clip(lower=100)
    df["type"] = df["payment_format"].map(CHANNEL_MAP).fillna("P2P")
    df["is_fraud"] = df["is_fraud"].astype(int)
    df["ring_gt"] = np.where(df["is_fraud"] == 1, "GT-IBM-" + df["from_bank"].astype(str), "")
    df["device_hash"] = "dev_" + df["from_acc"].str[-6:]
    df["dataset_source"] = "ibm_aml"
    return df[
        ["ts", "from_acc", "to_acc", "from_bank", "to_bank", "amount_paise", "type", "is_fraud", "ring_gt", "device_hash", "dataset_source"]
    ].reset_index(drop=True)
