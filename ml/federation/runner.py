from __future__ import annotations

from typing import Dict, List, Tuple
import numpy as np
from sklearn.metrics import average_precision_score, f1_score, recall_score, roc_auc_score
import torch
from torch_geometric.data import Data

from ml.config import BANK_CATALOG, MLConfig
from ml.federation.client import BankFlowerClient, get_weights, set_weights
from ml.federation.strategies import aggregate_round, build_strategy
from ml.models.dp_engine import compute_round_epsilon
from ml.models.gnn import FraudMeshGNN


def _eval_bank_probs(y_true: np.ndarray, probs: np.ndarray, threshold: float = 0.55) -> dict:
    preds = (probs >= threshold).astype(int)
    if len(np.unique(y_true)) < 2:
        return {"recall": 0.0, "f1": 0.0, "pr_auc": 0.0, "roc_auc": 0.5}
    return {
        "recall": float(recall_score(y_true, preds, zero_division=0)),
        "f1": float(f1_score(y_true, preds, zero_division=0)),
        "pr_auc": float(average_precision_score(y_true, probs)),
        "roc_auc": float(roc_auc_score(y_true, probs)),
    }


def train_federated_arm(
    bank_graphs: Dict[str, Data],
    cfg: MLConfig,
    strategy_name: str = "trimmed_mean",
    use_dp: bool = True,
    dp_noise_multiplier: float = 0.8,
    poisoned_bank: str | None = None,
    poison_mode: str = "signflip",
    isolated: bool = False,
) -> Tuple[Dict[str, np.ndarray], Dict[str, FraudMeshGNN], Dict[str, dict]]:
    """Train isolated (Arm A), naive FedAvg (Arm B), or FraudMesh Robust+DP (Arm C)."""
    torch.manual_seed(cfg.seed)
    banks = [b for b in cfg.banks if b in bank_graphs]
    clients: Dict[str, BankFlowerClient] = {
        b: BankFlowerClient(
            bank_id=b,
            data=bank_graphs[b],
            hidden_dim=cfg.hidden_dim,
            local_epochs=cfg.local_epochs,
            use_dp=use_dp,
            dp_noise_multiplier=dp_noise_multiplier,
            poison_mode=(poison_mode if b == poisoned_bank else None),
            seed=cfg.seed,
        )
        for b in banks
    }

    init_model = FraudMeshGNN(in_channels=bank_graphs[banks[0]].x.shape[1], hidden_channels=cfg.hidden_dim)
    global_weights = get_weights(init_model)

    if isolated:
        for b in banks:
            w, _, _ = clients[b].fit(global_weights, {})
            set_weights(clients[b].model, w)
    else:
        strategy = build_strategy(strategy_name, num_clients=len(banks), beta=0.2)
        for rnd in range(1, cfg.rounds + 1):
            updates = []
            for b in banks:
                w, n_ex, _ = clients[b].fit(global_weights, {"round": rnd})
                updates.append((w, n_ex))
            global_weights = aggregate_round(strategy, rnd, updates)
        for b in banks:
            set_weights(clients[b].model, global_weights)

    account_scores: Dict[str, np.ndarray] = {}
    bank_metrics: Dict[str, dict] = {}
    models: Dict[str, FraudMeshGNN] = {}
    for b in banks:
        probs = clients[b].predict_probs()
        mask = bank_graphs[b].owned_mask.cpu().numpy()
        y_true = bank_graphs[b].y.cpu().numpy()[mask]
        y_prob = probs[mask]
        bank_metrics[b] = _eval_bank_probs(y_true, y_prob)
        account_scores[b] = probs
        models[b] = clients[b].model

    return account_scores, models, bank_metrics


def build_global_score_map(
    bank_graphs: Dict[str, Data],
    account_scores: Dict[str, np.ndarray],
) -> Dict[str, float]:
    scores: Dict[str, float] = {}
    for b, data in bank_graphs.items():
        probs = account_scores[b]
        mask = data.owned_mask.cpu().numpy()
        for idx, tok in enumerate(data.account_tokens):
            if mask[idx] or tok not in scores:
                scores[tok] = float(probs[idx])
    return scores
