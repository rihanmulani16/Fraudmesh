from __future__ import annotations

from typing import Dict, List, Tuple
import flwr as fl
import numpy as np
import torch
from torch_geometric.data import Data

from ml.models.dp_engine import clip_and_noise_deltas, train_head_dp_sgd
from ml.models.gnn import FraudMeshGNN
from ml.models.losses import FocalLoss
from ml.federation.poisoning import poison_labels, poison_weight_update


def get_weights(model: torch.nn.Module) -> List[np.ndarray]:
    return [val.detach().cpu().numpy().copy() for val in model.state_dict().values()]


def set_weights(model: torch.nn.Module, weights: List[np.ndarray]) -> None:
    keys = list(model.state_dict().keys())
    state_dict = {k: torch.tensor(v) for k, v in zip(keys, weights)}
    model.load_state_dict(state_dict, strict=True)


class BankFlowerClient(fl.client.NumPyClient):
    """Per-bank Flower client keeping raw transaction graphs strictly inside bank boundaries."""

    def __init__(
        self,
        bank_id: str,
        data: Data,
        arch: str = "sage",
        hidden_dim: int = 64,
        local_epochs: int = 3,
        use_dp: bool = True,
        dp_noise_multiplier: float = 0.8,
        poison_mode: str | None = None,
        seed: int = 42,
    ) -> None:
        self.bank_id = bank_id
        self.data = data
        self.model = FraudMeshGNN(in_channels=data.x.shape[1], hidden_channels=hidden_dim, arch=arch)
        self.loss_fn = FocalLoss(alpha=0.75, gamma=2.0)
        self.local_epochs = local_epochs
        self.use_dp = use_dp
        self.dp_noise_multiplier = dp_noise_multiplier
        self.poison_mode = poison_mode
        self.seed = seed

    def get_parameters(self, config: Dict) -> List[np.ndarray]:
        return get_weights(self.model)

    def fit(self, parameters: List[np.ndarray], config: Dict) -> Tuple[List[np.ndarray], int, Dict]:
        set_weights(self.model, parameters)
        global_weights = [p.copy() for p in parameters]
        y_target = poison_labels(self.data.y) if self.poison_mode == "label_flip" else self.data.y

        # Train backbone + head locally
        self.model.train()
        opt = torch.optim.Adam(self.model.backbone.parameters(), lr=0.01, weight_decay=1e-4)
        for _ in range(self.local_epochs):
            opt.zero_grad()
            emb = self.model.backbone(self.data.x, self.data.edge_index)
            logits = self.model.head(emb)
            mask = self.data.owned_mask
            loss = self.loss_fn(logits[mask], y_target[mask])
            loss.backward()
            opt.step()

        # Tier 1 DP: Opacus DP-SGD on MLPClassifierHead (or standard Adam when DP disabled)
        with torch.no_grad():
            emb_detached = self.model.backbone(self.data.x, self.data.edge_index)[self.data.owned_mask]
        labels_owned = y_target[self.data.owned_mask]
        eps = float("inf")
        if self.use_dp and len(emb_detached) >= 32:
            self.model.head, eps = train_head_dp_sgd(
                self.model.head,
                emb_detached,
                labels_owned,
                self.loss_fn,
                noise_multiplier=max(0.4, self.dp_noise_multiplier),
                epochs=1,
            )
        else:
            head_opt = torch.optim.Adam(self.model.head.parameters(), lr=0.01)
            for _ in range(2):
                head_opt.zero_grad()
                loss_h = self.loss_fn(self.model.head(emb_detached), labels_owned)
                loss_h.backward()
                head_opt.step()

        updated = get_weights(self.model)
        if self.use_dp:
            deltas = [u - g for u, g in zip(updated, global_weights)]
            noisy_deltas = clip_and_noise_deltas(
                deltas,
                clipping_norm=2.0,
                noise_multiplier=self.dp_noise_multiplier * 0.05,
                seed=self.seed + hash(self.bank_id) % 1000,
            )
            updated = [g + d for g, d in zip(global_weights, noisy_deltas)]

        if self.poison_mode in ("signflip", "scaled_replacement"):
            updated = poison_weight_update(global_weights, updated, mode=self.poison_mode)

        return updated, int(self.data.owned_mask.sum().item()), {"epsilon": eps}

    def predict_probs(self) -> np.ndarray:
        self.model.eval()
        with torch.no_grad():
            logits = self.model(self.data.x, self.data.edge_index)
            return torch.sigmoid(logits).cpu().numpy()
