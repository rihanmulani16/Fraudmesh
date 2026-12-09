from __future__ import annotations

from typing import List
import numpy as np
import torch


def poison_labels(y: torch.Tensor) -> torch.Tensor:
    """Invert fraud labels for label-flip poisoning attack."""
    return 1 - y


def poison_weight_update(
    global_weights: List[np.ndarray],
    local_weights: List[np.ndarray],
    mode: str = "signflip",
    scale: float = 3.0,
) -> List[np.ndarray]:
    """Generate Byzantine malicious model update from a compromised bank."""
    if mode == "signflip":
        return [g - scale * (l - g) for g, l in zip(global_weights, local_weights)]
    if mode == "scaled_replacement":
        return [g + 10.0 * (l - g) for g, l in zip(global_weights, local_weights)]
    return local_weights
