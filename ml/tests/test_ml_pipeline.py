from pathlib import Path
import json
import torch

from ml.config import MLConfig
from ml.data_prep.graph_builder import build_per_bank_graphs
from ml.data_prep.synthetic_upi_twin import generate_synthetic_upi_twin
from ml.explainability.gnn_shap import enrich_ring_reasons
from ml.explainability.llm_narrator import generate_grounded_narrative
from ml.explainability.rag_cases import CaseRAGIndex, generate_closed_cases
from ml.explainability.validator import validate_narrative
from ml.federation.strategies import aggregate_round, build_strategy
from ml.models.dp_engine import train_head_dp_sgd
from ml.models.gnn import FraudMeshGNN
from ml.models.losses import FocalLoss
from ml.ring_discovery.discovery import discover_rings
from ml.ring_discovery.evaluation import evaluate_ring_discovery
from ml.ring_discovery.psi_linkage import build_registry_payload, ecdh_psi_intersection


def test_opacus_layernorm_dp_step():
    model = FraudMeshGNN(in_channels=12, hidden_channels=64)
    emb = torch.randn(64, 64)
    labels = torch.randint(0, 2, (64,))
    dp_head, eps = train_head_dp_sgd(model.head, emb, labels, FocalLoss(), noise_multiplier=1.0, epochs=1)
    assert eps > 0
    assert dp_head(emb[:4]).shape == (4,)


def test_validator_rejects_uncited_numbers():
    sample = json.loads(Path("contract/sample/ring.sample.json").read_text(encoding="utf-8"))
    bad_num = {
        "sentences": [{"sentence": "Account acc_8f2c1101 moved 999.5 lakhs instantly.", "cites": ["rs_1"]}],
        "source": "llm",
    }
    bad_cite = {"sentences": [{"sentence": "Suspicious velocity.", "cites": []}], "source": "llm"}
    bad_entity = {"sentences": [{"sentence": "Account acc_ghost_999 moved funds.", "cites": ["rs_1"]}], "source": "llm"}
    assert validate_narrative(bad_num, sample) is False
    assert validate_narrative(bad_cite, sample) is False
    assert validate_narrative(bad_entity, sample) is False
    assert validate_narrative(sample["narrative"], sample) is True


def test_psi_linkage_no_raw_pii():
    cfg = MLConfig(num_banks=4, rounds=1)
    df, _ = generate_synthetic_upi_twin(cfg.banks, num_accounts=400, num_benign_txns=1500, num_rings=6)
    scores = {a: 0.9 for a in df["from_acc"].head(5)}
    payload, _ = build_registry_payload(df, scores, tau_low=0.45, round_salt="test_salt")
    assert len(payload) > 0
    assert all(tok.startswith("acc_") for tok in payload["token_u"])
    shared = ecdh_psi_intersection(["u1", "u2", "u3"], ["u2", "u4"])
    assert shared == {"u2"}


def test_flower_krum_and_trimmed_mean():
    import numpy as np

    honest = [np.ones((4, 4), dtype=np.float32) for _ in range(3)]
    malicious = np.full((4, 4), -100.0, dtype=np.float32)
    updates = [( [w], 100 ) for w in honest] + [( [malicious], 100 )]
    krum = build_strategy("krum", num_clients=4)
    trim = build_strategy("trimmed_mean", num_clients=4, beta=0.25)
    assert np.allclose(aggregate_round(krum, 1, updates)[0], 1.0)
    assert np.allclose(aggregate_round(trim, 1, updates)[0], 1.0)


def test_ring_discovery_and_rag():
    cfg = MLConfig(num_banks=4, rounds=1)
    df, gt = generate_synthetic_upi_twin(cfg.banks, num_accounts=600, num_benign_txns=2000, num_rings=10)
    graphs = build_per_bank_graphs(df, cfg.banks)
    assert len(graphs) == 4
    scores = {a: 0.92 for a in df[df["is_fraud"] == 1]["from_acc"].unique()}
    scores.update({a: 0.88 for a in df[df["is_fraud"] == 1]["to_acc"].unique()})
    rings = discover_rings(df, scores, cfg, ground_truth_map=gt)
    assert len(rings) >= 3
    ev = evaluate_ring_discovery(rings, gt)
    assert ev["recall"] > 0.3
    r0 = enrich_ring_reasons(rings[0])
    narr = generate_grounded_narrative(r0, provider="template")
    assert validate_narrative(narr, r0)
    cases = generate_closed_cases(30)
    rag = CaseRAGIndex(cases)
    assert len(rag.query_ring(r0, top_k=3)) == 3
