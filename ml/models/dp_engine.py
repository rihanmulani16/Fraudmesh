from __future__ import annotations

import copy
from typing import List, Tuple
import numpy as np
from opacus import PrivacyEngine
from opacus.accountants import RDPAccountant
from opacus.validators import ModuleValidator
import torch
from torch.utils.data import DataLoader, TensorDataset

from ml.models.gnn import MLPClassifierHead


def validate_dp_head(head: MLPClassifierHead) -> MLPClassifierHead:
    errors = ModuleValidator.validate(head, strict=False)
    if errors:
        head = ModuleValidator.fix(head)  # type: ignore[assignment]
    return head


def train_head_dp_sgd(
    head: MLPClassifierHead,
    embeddings: torch.Tensor,
    labels: torch.Tensor,
    loss_fn: torch.nn.Module,
    noise_multiplier: float = 1.1,
    max_grad_norm: float = 1.0,
    lr: float = 1e-2,
    epochs: int = 2,
    delta: float = 1e-5,
) -> Tuple[MLPClassifierHead, float]:
    """Tier 1 DP: run Opacus DP-SGD on an isolated copy of MLPClassifierHead (no leaked hooks)."""
    work_head = validate_dp_head(copy.deepcopy(head))
    work_head.train()
    batch_size = max(16, min(128, len(embeddings) // 4))
    ds = TensorDataset(embeddings.detach(), labels.detach())
    loader = DataLoader(ds, batch_size=batch_size, shuffle=True, drop_last=False)

    optimizer = torch.optim.Adam(work_head.parameters(), lr=lr)
    privacy_engine = PrivacyEngine()
    dp_head, dp_opt, dp_loader = privacy_engine.make_private(
        module=work_head,
        optimizer=optimizer,
        data_loader=loader,
        noise_multiplier=noise_multiplier,
        max_grad_norm=max_grad_norm,
    )

    for _ in range(epochs):
        for bx, by in dp_loader:
            dp_opt.zero_grad()
            logits = dp_head(bx)
            loss = loss_fn(logits, by)
            loss.backward()
            dp_opt.step()

    eps = float(privacy_engine.get_epsilon(delta))
    # Copy trained parameters back onto clean hook-free head
    head.load_state_dict(dp_head._module.state_dict())  # type: ignore[attr-defined]
    return head, eps


def clip_and_noise_deltas(
    deltas: List[np.ndarray],
    clipping_norm: float = 1.0,
    noise_multiplier: float = 0.8,
    seed: int = 42,
) -> List[np.ndarray]:
    """Tier 2 DP: L2 clip GNNBackbone parameter updates and add calibrated Gaussian noise."""
    rng = np.random.default_rng(seed)
    flat_sq = sum(float(np.sum(d ** 2)) for d in deltas)
    l2_norm = float(np.sqrt(max(flat_sq, 1e-12)))
    scale = min(1.0, clipping_norm / l2_norm)
    noisy: List[np.ndarray] = []
    sigma = noise_multiplier * clipping_norm
    for d in deltas:
        clipped = d * scale
        noise = rng.normal(0.0, sigma, size=d.shape).astype(d.dtype)
        noisy.append(clipped + noise)
    return noisy


def compute_round_epsilon(noise_multiplier: float, sample_rate: float, rounds: int, delta: float = 1e-5) -> float:
    accountant = RDPAccountant()
    for _ in range(max(1, rounds)):
        accountant.step(noise_multiplier=noise_multiplier, sample_rate=sample_rate)
    return float(accountant.get_epsilon(delta=delta))
