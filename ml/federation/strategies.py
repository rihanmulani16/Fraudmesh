from __future__ import annotations

from typing import List, Tuple
from flwr.common import FitRes, Parameters, Status, Code, ndarrays_to_parameters, parameters_to_ndarrays
from flwr.server.strategy import FedAvg, FedTrimmedAvg, Krum
import numpy as np


def build_strategy(name: str, num_clients: int, beta: float = 0.2, num_malicious: int = 1):
    name = name.lower()
    if name == "krum":
        return Krum(
            fraction_fit=1.0,
            fraction_evaluate=1.0,
            min_fit_clients=num_clients,
            min_available_clients=num_clients,
            num_malicious_clients=min(num_malicious, max(0, (num_clients - 3) // 2)),
            num_clients_to_keep=max(1, num_clients - num_malicious),
        )
    if name in ("trimmed_mean", "fedtrimmedavg"):
        return FedTrimmedAvg(
            fraction_fit=1.0,
            fraction_evaluate=1.0,
            min_fit_clients=num_clients,
            min_available_clients=num_clients,
            beta=beta,
        )
    return FedAvg(
        fraction_fit=1.0,
        fraction_evaluate=1.0,
        min_fit_clients=num_clients,
        min_available_clients=num_clients,
    )


def aggregate_round(
    strategy,
    server_round: int,
    client_updates: List[Tuple[List[np.ndarray], int]],
) -> List[np.ndarray]:
    """Run Flower's strategy.aggregate_fit directly on client ndarray updates."""
    results = []
    for idx, (weights, num_examples) in enumerate(client_updates):
        fit_res = FitRes(
            status=Status(code=Code.OK, message="OK"),
            parameters=ndarrays_to_parameters(weights),
            num_examples=max(1, num_examples),
            metrics={},
        )
        results.append((None, fit_res))  # type: ignore[arg-type]
    agg_params, _ = strategy.aggregate_fit(server_round, results, [])
    assert isinstance(agg_params, Parameters), "Flower strategy failed to return aggregated parameters"
    return parameters_to_ndarrays(agg_params)
