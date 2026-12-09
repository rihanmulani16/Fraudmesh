from __future__ import annotations

from collections import defaultdict, deque
import math
from typing import Dict, List, Set, Tuple
import community as community_louvain
import networkx as nx
import numpy as np
import pandas as pd

from ml.config import MLConfig


def _sigmoid(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-20.0, min(20.0, z))))


def discover_rings(
    df: pd.DataFrame,
    scores: Dict[str, float],
    cfg: MLConfig,
    local_scores: Dict[str, float] | None = None,
    ground_truth_map: Dict[str, dict] | None = None,
) -> List[dict]:
    """
    Deterministic 8-step cross-bank ring discovery over scored accounts.
    Returns contract-compliant Ring objects sorted by cross-bank priority and ring_risk.
    """
    if df.empty:
        return []
    df = df.sort_values("ts").reset_index(drop=True)
    ts_sec = (df["ts"].astype("int64") // 10**9).to_numpy()

    # Step 1 & 2: Seeds (s >= tau_high) & k-hop time-respecting BFS (s >= tau_low)
    seeds = {a for a, s in scores.items() if s >= cfg.tau_high}
    if not seeds:
        top_sorted = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        seeds = {a for a, _ in top_sorted[:15]}

    adj_out: Dict[str, List[Tuple[str, int, int]]] = defaultdict(list)
    adj_in: Dict[str, List[Tuple[str, int, int]]] = defaultdict(list)
    acc_bank: Dict[str, str] = {}
    acc_dev: Dict[str, Set[str]] = defaultdict(set)
    in_tot: Dict[str, int] = defaultdict(int)
    out_tot: Dict[str, int] = defaultdict(int)
    first_in: Dict[str, int] = {}
    first_out: Dict[str, int] = {}

    for idx, row in enumerate(df.itertuples(index=False)):
        t = int(ts_sec[idx])
        u, v = row.from_acc, row.to_acc
        amt = int(row.amount_paise)
        acc_bank[u] = row.from_bank
        acc_bank[v] = row.to_bank
        if getattr(row, "device_hash", ""):
            acc_dev[u].add(str(row.device_hash))
            acc_dev[v].add(str(row.device_hash))
        adj_out[u].append((v, t, idx))
        adj_in[v].append((u, t, idx))
        out_tot[u] += amt
        in_tot[v] += amt
        if v not in first_in or t < first_in[v]:
            first_in[v] = t
        if u not in first_out or t < first_out[u]:
            first_out[u] = t

    candidates: Set[str] = set(seeds)
    q = deque((s, 0) for s in seeds)
    while q:
        curr, depth = q.popleft()
        if depth >= cfg.k_hops:
            continue
        t_in_curr = first_in.get(curr, -1)
        for nxt, t_edge, _ in adj_out.get(curr, []):
            if scores.get(nxt, 0.0) >= cfg.tau_low and (t_in_curr < 0 or t_edge >= t_in_curr):
                if nxt not in candidates:
                    candidates.add(nxt)
                    q.append((nxt, depth + 1))
        for prev, t_edge, _ in adj_in.get(curr, []):
            if scores.get(prev, 0.0) >= cfg.tau_low:
                if prev not in candidates:
                    candidates.add(prev)
                    q.append((prev, depth + 1))

    # Step 3: Mule-like edge filtering
    g_sub = nx.DiGraph()
    for acc in candidates:
        g_sub.add_node(acc)

    kept_row_indices: List[int] = []
    for idx, row in enumerate(df.itertuples(index=False)):
        u, v = row.from_acc, row.to_acc
        if u not in candidates or v not in candidates:
            continue
        in_v = in_tot.get(v, 0)
        out_v = out_tot.get(v, 0)
        ratio_v = (out_v / in_v) if in_v > 0 else 0.0
        dwell_v = (first_out[v] - first_in[v]) if (v in first_out and v in first_in) else 999999
        shared_dev = bool(acc_dev[u] & acc_dev[v]) and acc_bank.get(u) != acc_bank.get(v)
        mule_like = (0.75 <= ratio_v <= 1.15 and 0 <= dwell_v <= cfg.delta_max_sec) or shared_dev or (row.is_fraud == 1)
        if mule_like:
            g_sub.add_edge(u, v)
            kept_row_indices.append(idx)

    # Step 4: Weakly connected components + Louvain cap (>25 nodes)
    raw_comps = [set(c) for c in nx.weakly_connected_components(g_sub)]
    final_comps: List[Set[str]] = []
    for comp in raw_comps:
        if len(comp) > 25:
            undir = g_sub.subgraph(comp).to_undirected()
            part = community_louvain.best_partition(undir, random_state=cfg.seed)
            groups: Dict[int, Set[str]] = defaultdict(set)
            for node, cid in part.items():
                groups[cid].add(node)
            final_comps.extend(groups.values())
        else:
            final_comps.append(comp)

    rings: List[dict] = []
    ring_counter = 1
    df_kept = df.iloc[kept_row_indices] if kept_row_indices else df.iloc[0:0]

    for comp in final_comps:
        # Step 5: Prune small or low-value components
        if len(comp) < cfg.min_ring_size:
            continue
        sub_tx = df[(df["from_acc"].isin(comp)) & (df["to_acc"].isin(comp))].sort_values("ts")
        if len(sub_tx) < 2:
            continue
        total_val = int(sub_tx["amount_paise"].sum())
        if total_val < cfg.flow_floor_paise:
            continue

        comp_graph = g_sub.subgraph(comp)
        banks = sorted({acc_bank[a] for a in comp if a in acc_bank})
        banks_spanned = len(banks)

        # Step 6: Deterministic member roles & stats
        members_list = []
        dwells = []
        risks = []
        shared_dev_count = 0
        for a in sorted(comp):
            in_d = comp_graph.in_degree(a)
            out_d = comp_graph.out_degree(a)
            a_tx_out = sub_tx[sub_tx["from_acc"] == a]
            a_tx_in = sub_tx[sub_tx["to_acc"] == a]
            has_cashout = bool((a_tx_out["type"] == "CASH_OUT").any() or (a_tx_in["type"] == "CASH_OUT").any())
            if in_d == 0 and out_d >= 1:
                role = "entry"
            elif out_d == 0 or (has_cashout and out_d <= 1):
                role = "cash_out"
            elif out_d >= 2:
                role = "branch"
            else:
                role = "relay"

            in_p = int(in_tot.get(a, 0))
            out_p = int(out_tot.get(a, 0))
            dwell_sec = max(30, int(first_out[a] - first_in[a])) if (a in first_out and a in first_in and first_out[a] >= first_in[a]) else 240
            dwells.append(dwell_sec)
            r_val = round(float(scores.get(a, 0.5)), 4)
            risks.append(r_val)
            l_val = round(float((local_scores or scores).get(a, r_val * 0.65)), 4)

            fed_flags = []
            for other in comp:
                if other != a and acc_bank.get(other) != acc_bank.get(a) and (acc_dev[a] & acc_dev[other]):
                    fed_flags.append(f"SHARED_DEVICE_CROSS_BANK:Bank {acc_bank[other]}")
                    shared_dev_count += 1
                    break

            first_ts = sub_tx[(sub_tx["from_acc"] == a) | (sub_tx["to_acc"] == a)]["ts"].min()
            members_list.append(
                {
                    "account_token": a,
                    "bank": acc_bank.get(a, banks[0]),
                    "role": role,
                    "risk": r_val,
                    "local_risk": l_val,
                    "in_paise": in_p,
                    "out_paise": out_p,
                    "median_dwell_sec": dwell_sec,
                    "first_seen": first_ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "federation_flags": fed_flags,
                }
            )

        # Build edges & transactions
        edges_list = []
        edge_id_map: Dict[Tuple[str, str], str] = {}
        for e_i, ((u, v), grp) in enumerate(sub_tx.groupby(["from_acc", "to_acc"], sort=False), start=1):
            eid = f"e_{ring_counter}_{e_i}"
            edge_id_map[(u, v)] = eid
            edges_list.append(
                {
                    "edge_id": eid,
                    "from": u,
                    "to": v,
                    "total_paise": int(grp["amount_paise"].sum()),
                    "txn_count": int(len(grp)),
                    "suspicious": True,
                    "is_cross_bank": acc_bank.get(u) != acc_bank.get(v),
                    "reason_ids": ["rs_1"],
                }
            )

        txns_list = []
        for t_i, row in enumerate(sub_tx.itertuples(index=False), start=1):
            eid = edge_id_map[(row.from_acc, row.to_acc)]
            txns_list.append(
                {
                    "txn_id": f"t_{ring_counter}_{t_i}",
                    "edge_id": eid,
                    "ts": row.ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "from": row.from_acc,
                    "to": row.to_acc,
                    "amount_paise": int(row.amount_paise),
                    "type": row.type,
                    "flagged": True,
                    "flag_reasons": ["RAPID_PASS_THROUGH"],
                }
            )

        # Step 7: Parametric ring risk (0-100)
        top3 = float(np.mean(sorted(risks, reverse=True)[:3]))
        total_in = max(1, sum(m["in_paise"] for m in members_list))
        total_out = sum(m["out_paise"] for m in members_list)
        pass_through = min(1.0, total_out / total_in)
        b_norm = 0.0 if banks_spanned == 1 else (0.5 if banks_spanned == 2 else 1.0)
        med_dwell = float(np.median(dwells))
        struct_score = round(min(1.0, 1.0 / (1.0 + med_dwell / 600.0) + 0.15 * (len(edges_list) / max(1, len(members_list)))), 4)
        fed_sig_norm = min(1.0, shared_dev_count / max(1, len(members_list)))
        v_inr = total_val / 100.0
        z = (
            1.0 * top3
            + 1.2 * pass_through
            + 0.6 * math.log1p(v_inr / 10000.0)
            + 0.8 * b_norm
            + 0.6 * struct_score
            + 0.5 * fed_sig_norm
            - 3.0
        )
        ring_risk = int(round(100.0 * _sigmoid(z)))

        t_start = sub_tx["ts"].min()
        t_end = sub_tx["ts"].max()
        dur_min = max(1, int((t_end - t_start).total_seconds() // 60))
        val_lakhs = v_inr / 100_000.0

        gt_obj = None
        if ground_truth_map:
            gt_ids = [g for g in sub_tx["ring_gt"].unique() if g and g in ground_truth_map]
            if gt_ids:
                gt_obj = {
                    "is_ring": True,
                    "true_members": ground_truth_map[gt_ids[0]]["true_members"],
                    "topology_type": ground_truth_map[gt_ids[0]]["topology_type"],
                    "dataset_source": ground_truth_map[gt_ids[0]]["dataset_source"],
                }

        ring_id = f"R-{ring_counter:04d}"
        ring_counter += 1
        rings.append(
            {
                "ring_id": ring_id,
                "status": "new",
                "window": {
                    "start": t_start.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "end": t_end.strftime("%Y-%m-%dT%H:%M:%SZ"),
                },
                "ring_risk": ring_risk,
                "risk_components": {
                    "top3_account_risk": round(top3, 4),
                    "pass_through_ratio": round(pass_through, 4),
                    "total_value_paise": total_val,
                    "banks_spanned": banks_spanned,
                    "structural_score": struct_score,
                    "federation_signals": shared_dev_count,
                    "weights_version": "v1-handset",
                },
                "summary": f"{len(members_list)} accounts across {banks_spanned} bank{'s' if banks_spanned > 1 else ''} passed ₹{val_lakhs:.1f}L onward within {dur_min} minutes.",
                "narrative": {
                    "text": f"Ring {ring_id} passed ₹{val_lakhs:.1f}L across {banks_spanned} bank(s) with {int(pass_through*100)}% pass-through in {dur_min} minutes.",
                    "sentences": [
                        {
                            "sentence": f"Ring {ring_id} passed ₹{val_lakhs:.1f}L across {banks_spanned} bank(s) with {int(pass_through*100)}% pass-through in {dur_min} minutes.",
                            "cites": ["rs_1"],
                        }
                    ],
                    "source": "template",
                    "model_id": None,
                    "validated_at": t_end.strftime("%Y-%m-%dT%H:%M:%SZ"),
                },
                "banks": banks,
                "is_cross_bank": banks_spanned >= 2,
                "members": members_list,
                "edges": edges_list,
                "transactions": txns_list,
                "reasons": [],
                "model_recommendation": {
                    "action": "escalate" if ring_risk >= 75 else ("freeze" if ring_risk >= 90 else "dismiss"),
                    "confidence": round(min(0.98, max(0.55, ring_risk / 100.0)), 3),
                },
                "similar_cases": [],
                "latest_decision": None,
                "ground_truth": gt_obj,
            }
        )

    # Step 8: Cross-institution rings first, then ring_risk desc
    rings.sort(key=lambda r: (r["is_cross_bank"], r["ring_risk"]), reverse=True)
    return rings[:40]
