"""
Helper script to download public Kaggle datasets into data/raw/ when Kaggle CLI credentials exist.
Run: python -m ml.data_prep.fetch_datasets
"""
from __future__ import annotations

from pathlib import Path
import subprocess

DATASETS = [
    "ealtman2019/ibm-transactions-for-anti-money-laundering-aml",
    "ealaxi/paysim1",
    "sgpjesus/bank-account-fraud-dataset-neurips-2022",
]


def fetch_all(raw_dir: Path = Path("data/raw")) -> None:
    raw_dir.mkdir(parents=True, exist_ok=True)
    for slug in DATASETS:
        print(f"Downloading {slug} -> {raw_dir} ...")
        subprocess.run(
            ["kaggle", "datasets", "download", "-d", slug, "-p", str(raw_dir), "--unzip"],
            check=False,
        )


if __name__ == "__main__":
    fetch_all()
