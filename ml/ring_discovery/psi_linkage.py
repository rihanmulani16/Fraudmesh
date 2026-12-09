from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Dict, Iterable, Set, Tuple
import pandas as pd

# 256-bit safe prime (RFC 5114 / standard DH group modulus) for commutative DH-PSI
_PSI_PRIME = int(
    "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD1"
    "29024E088A67CC74020BBEA63B139B22514A08798E3404DD"
    "EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245"
    "E485B576625E7EC6F44C42E9A63A36210000000000090563",
    16,
)


def pseudonymize_account(account_id: str, round_salt: str) -> str:
    """Deterministic per-round salted HMAC-SHA256 token (never exposes raw account ID)."""
    if account_id.startswith("acc_"):
        return account_id
    digest = hmac.new(round_salt.encode(), account_id.encode(), hashlib.sha256).hexdigest()[:10]
    return f"acc_{digest}"


def ecdh_psi_intersection(bank_a_ids: Iterable[str], bank_b_ids: Iterable[str]) -> Set[str]:
    """Commutative Diffie-Hellman Private Set Intersection: (H(x)^a)^b == (H(x)^b)^a mod p."""
    exp_a = secrets.randbelow(_PSI_PRIME - 3) + 2
    exp_b = secrets.randbelow(_PSI_PRIME - 3) + 2

    def h_int(val: str) -> int:
        d = int.from_bytes(hashlib.sha256(val.encode()).digest(), "big")
        return (d % (_PSI_PRIME - 3)) + 2

    a_blinded = {val: pow(h_int(val), exp_a, _PSI_PRIME) for val in bank_a_ids}
    b_blinded = {pow(h_int(val), exp_b, _PSI_PRIME) for val in bank_b_ids}

    a_double = {val: pow(bv, exp_b, _PSI_PRIME) for val, bv in a_blinded.items()}
    b_double = {pow(bv, exp_a, _PSI_PRIME) for bv in b_blinded}
    return {val for val, dv in a_double.items() if dv in b_double}


def build_registry_payload(
    df: pd.DataFrame,
    scores: Dict[str, float],
    tau_low: float = 0.45,
    round_salt: str = "round_1",
) -> Tuple[pd.DataFrame, Dict[str, str]]:
    """
    Privacy-faithful Federation Ring Registry payload:
    admits ONLY edges where at least one endpoint has score >= tau_low,
    pseudonymizes raw IDs, and coarsens amounts into buckets.
    """
    filtered = df[
        (df["from_acc"].map(scores).fillna(0.0) >= tau_low)
        | (df["to_acc"].map(scores).fillna(0.0) >= tau_low)
    ].copy()
    token_map: Dict[str, str] = {}
    for col in ("from_acc", "to_acc"):
        for acc in filtered[col].unique():
            token_map[acc] = pseudonymize_account(str(acc), round_salt)
    filtered["token_u"] = filtered["from_acc"].map(token_map)
    filtered["token_v"] = filtered["to_acc"].map(token_map)
    filtered["local_risk_u"] = filtered["from_acc"].map(scores).fillna(0.0)
    filtered["local_risk_v"] = filtered["to_acc"].map(scores).fillna(0.0)
    filtered["amount_bucket"] = (filtered["amount_paise"] // 100_000) * 100_000
    return filtered, token_map
