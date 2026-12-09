from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch_geometric.nn import GATv2Conv, SAGEConv


class GNNBackbone(nn.Module):
    """LayerNorm-based GraphSAGE or GATv2 backbone (BatchNorm-free for Opacus DP safety)."""

    def __init__(self, in_channels: int = 12, hidden_channels: int = 64, arch: str = "sage", dropout: float = 0.25) -> None:
        super().__init__()
        self.arch = arch
        if arch == "gatv2":
            self.conv1 = GATv2Conv(in_channels, hidden_channels // 2, heads=2, concat=True)
            self.conv2 = GATv2Conv(hidden_channels, hidden_channels // 2, heads=2, concat=True)
        else:
            self.conv1 = SAGEConv(in_channels, hidden_channels)
            self.conv2 = SAGEConv(hidden_channels, hidden_channels)

        self.norm1 = nn.LayerNorm(hidden_channels)
        self.norm2 = nn.LayerNorm(hidden_channels)
        self.skip = nn.Linear(in_channels, hidden_channels)
        self.dropout = dropout

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        res = self.skip(x)
        h = self.conv1(x, edge_index)
        h = self.norm1(h)
        h = F.relu(h)
        h = F.dropout(h, p=self.dropout, training=self.training)
        h = self.conv2(h, edge_index)
        h = self.norm2(h + res)
        return F.relu(h)


class MLPClassifierHead(nn.Module):
    """Opacus DP-SGD compatible classifier head operating on node embeddings."""

    def __init__(self, hidden_channels: int = 64, dropout: float = 0.2) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(hidden_channels, 32),
            nn.LayerNorm(32),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(32, 1),
        )

    def forward(self, h: torch.Tensor) -> torch.Tensor:
        return self.net(h).squeeze(-1)


class FraudMeshGNN(nn.Module):
    """Unified GNN wrapper used for inference and PyG GNNExplainer attribution."""

    def __init__(self, in_channels: int = 12, hidden_channels: int = 64, arch: str = "sage") -> None:
        super().__init__()
        self.backbone = GNNBackbone(in_channels=in_channels, hidden_channels=hidden_channels, arch=arch)
        self.head = MLPClassifierHead(hidden_channels=hidden_channels)

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        emb = self.backbone(x, edge_index)
        return self.head(emb)
