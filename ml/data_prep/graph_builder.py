from __future__ import annotations

from typing import Dict, List
import numpy as np
import pandas as pd
import torch
from torch_geometric.data import Data

CHANNEL_INDEX = {"P2P": 0.0, "P2M": 0.25, "TRANSFER": 0.5, "UPI_COLLECT": 0.75, "CASH_OUT": 1.0}


def build_per_bank_graphs(df: pd.DataFrame, banks: List[str]) -> Dict[str, Data]:
    """Construct isolated PyG Data objects per bank using strictly local + counterparty-touching edges."""
    bank_graphs: Dict[str, Data] = {}
    df = df.sort_values("ts").reset_index(drop=True)
    ts_sec = (df["ts"].astype("int64") // 10**9).to_numpy()

    for bank in banks:
        sub = df[(df["from_bank"] == bank) | (df["to_bank"] == bank)].copy()
        if sub.empty:
            continue
        sub_ts = (sub["ts"].astype("int64") // 10**9).to_numpy()
        nodes = pd.unique(sub[["from_acc", "to_acc"]].values.ravel("K"))
        idx_map = {acc: i for i, acc in enumerate(nodes)}
        n = len(nodes)

        # Node ownership & labels (local bank accounts vs external boundary stubs)
        acc_bank = {}
        for _, r in sub.iterrows():
            acc_bank[r["from_acc"]] = r["from_bank"]
            acc_bank[r["to_acc"]] = r["to_bank"]

        in_deg = np.zeros(n, dtype=np.float32)
        out_deg = np.zeros(n, dtype=np.float32)
        in_amt = np.zeros(n, dtype=np.float32)
        out_amt = np.zeros(n, dtype=np.float32)
        cross_cnt = np.zeros(n, dtype=np.float32)
        round_cnt = np.zeros(n, dtype=np.float32)
        cashout_flag = np.zeros(n, dtype=np.float32)
        fraud_y = np.zeros(n, dtype=np.int64)
        in_times: list[list[int]] = [[] for _ in range(n)]
        out_times: list[list[int]] = [[] for _ in range(n)]
        payees: list[set[int]] = [set() for _ in range(n)]

        src_list, dst_list, edge_feats = [], [], []
        last_in_time = np.full(n, -1, dtype=np.int64)

        for row_i, row in enumerate(sub.itertuples(index=False)):
            u = idx_map[row.from_acc]
            v = idx_map[row.to_acc]
            t = int(sub_ts[row_i])
            amt = float(row.amount_paise)
            is_cross = 1.0 if row.from_bank != row.to_bank else 0.0
            is_round = 1.0 if (row.amount_paise % 100_000 == 0) else 0.0
            is_new_payee = 1.0 if v not in payees[u] else 0.0
            payees[u].add(v)

            dt_in = float(t - last_in_time[u]) if last_in_time[u] >= 0 else 86400.0
            last_in_time[v] = t

            out_deg[u] += 1
            in_deg[v] += 1
            out_amt[u] += amt
            in_amt[v] += amt
            cross_cnt[u] += is_cross
            cross_cnt[v] += is_cross
            round_cnt[u] += is_round
            if row.type == "CASH_OUT":
                cashout_flag[u] = 1.0
                cashout_flag[v] = 1.0
            if row.is_fraud == 1:
                fraud_y[u] = 1
                fraud_y[v] = 1

            in_times[v].append(t)
            out_times[u].append(t)

            src_list.append(u)
            dst_list.append(v)
            edge_feats.append(
                [
                    np.log1p(amt / 100.0),
                    min(1.0, max(0.0, dt_in / 3600.0)),
                    is_cross,
                    CHANNEL_INDEX.get(row.type, 0.0),
                    is_round,
                    is_new_payee,
                ]
            )

        dwell = np.full(n, 3600.0, dtype=np.float32)
        vel_1h = np.zeros(n, dtype=np.float32)
        vel_24h = np.zeros(n, dtype=np.float32)
        for i in range(n):
            if in_times[i] and out_times[i]:
                diffs = [ot - it for it in in_times[i] for ot in out_times[i] if ot >= it]
                if diffs:
                    dwell[i] = float(np.median(diffs))
            all_t = sorted(in_times[i] + out_times[i])
            if all_t:
                span_days = max(1.0, (all_t[-1] - all_t[0]) / 86400.0)
                vel_24h[i] = len(all_t) / span_days
                vel_1h[i] = float(sum(1 for t in all_t if t - all_t[0] <= 3600))

        tot_deg = np.maximum(1.0, in_deg + out_deg)
        feats = np.stack(
            [
                np.log1p(in_deg),
                np.log1p(out_deg),
                np.log1p(in_amt / 100.0),
                np.log1p(out_amt / 100.0),
                np.minimum(2.0, out_amt / (in_amt + 100.0)),
                np.minimum(1.0, dwell / 3600.0),
                np.log1p(vel_1h),
                np.log1p(vel_24h),
                np.array([len(p) / max(1.0, out_deg[i]) for i, p in enumerate(payees)], dtype=np.float32),
                round_cnt / np.maximum(1.0, out_deg),
                cross_cnt / tot_deg,
                cashout_flag,
            ],
            axis=1,
        ).astype(np.float32)

        # Standardize features per bank locally
        mean = feats.mean(axis=0, keepdims=True)
        std = feats.std(axis=0, keepdims=True) + 1e-6
        feats_norm = (feats - mean) / std

        owned_mask = torch.tensor([acc_bank.get(a) == bank for a in nodes], dtype=torch.bool)
        data = Data(
            x=torch.tensor(feats_norm, dtype=torch.float32),
            x_raw=torch.tensor(feats, dtype=torch.float32),
            edge_index=torch.tensor([src_list, dst_list], dtype=torch.long),
            edge_attr=torch.tensor(edge_feats, dtype=torch.float32),
            y=torch.tensor(fraud_y, dtype=torch.long),
            owned_mask=owned_mask,
        )
        data.account_tokens = [str(a) for a in nodes]
        data.bank_id = bank
        bank_graphs[bank] = data

    return bank_graphs
