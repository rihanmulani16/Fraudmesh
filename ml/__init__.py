from dataclasses import dataclass, field
import os
from typing import Dict, List

BANK_CATALOG: Dict[str, str] = {
    "A": "SBI",
    "B": "HDFC",
    "C": "ICICI",
    "D": "PNB",
    "E": "Axis",
    "F": "Kotak",
}

REASON_TYPES: List[str] = [
    "RAPID_PASS_THROUGH",
    "AMOUNT_SPLITTING",
    "NEW_PAYEE_BURST",
    "FAN_IN_FAN_OUT",
    "ROUND_AMOUNT",
    "SHARED_DEVICE_CROSS_BANK",
    "DORMANT_REACTIVATION",
    "CASH_OUT_TERMINAL",
    "RING_TOPOLOGY_MATCH",
]

NODE_FEATURE_NAMES: List[str] = [
    "in_degree_log",
    "out_degree_log",
    "total_in_paise_log",
    "total_out_paise_log",
    "flow_through_ratio",
    "median_dwell_sec_norm",
    "velocity_1h_peak",
    "velocity_24h_mean",
    "new_payee_ratio",
    "round_amount_ratio",
    "cross_bank_edge_ratio",
    "cash_out_terminal_flag",
]

EDGE_FEATURE_NAMES: List[str] = [
    "amount_paise_log",
    "time_since_prev_inflow_sec_norm",
    "is_cross_bank",
    "channel_encoded",
    "is_round_amount",
    "is_new_payee",
]


@dataclass
class MLConfig:
    num_banks: int = int(os.getenv("NUM_BANKS", "4"))
    dirichlet_alpha: float = float(os.getenv("DIRICHLET_ALPHA", "0.5"))
    dp_epsilon: float = float(os.getenv("DP_EPSILON", "4.0"))
    dp_delta: float = 1e-5
    tau_high: float = 0.80
    tau_low: float = 0.45
    delta_max_sec: int = 1800
    k_hops: int = 2
    min_ring_size: int = 3
    flow_floor_paise: int = 1_000_000
    rounds: int = 10
    local_epochs: int = 3
    hidden_dim: int = 64
    seed: int = 42
    banks: List[str] = field(init=False)

    def __post_init__(self) -> None:
        n = max(4, min(6, self.num_banks))
        self.banks = list(BANK_CATALOG.keys())[:n]
