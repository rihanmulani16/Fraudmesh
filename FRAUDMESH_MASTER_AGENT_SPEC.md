# FraudMesh — Master AI-Agent Build & Deployment Specification

> **Purpose of This Document**
> Hand this file together with the `contract/` directory directly to an autonomous coding AI agent (or multi-agent team) to build, verify, and deploy the complete **FraudMesh** industry project end-to-end. Every dataset choice, mathematical formulation, model architecture, privacy boundary, API route, visual token, UI interaction, and deployment manifest is pinned down here. Do not improvise fields or endpoints outside `contract/openapi.yaml` and `contract/schemas/*.schema.json`.

---

## 0. Project Identity, Academic Traceability & Design Mandate

### 0.1 Project Metadata
- **Project Name:** **FraudMesh** (ML Core: **FraudMesh Core** | Analyst Web Application: **FraudMesh Console**)
- **Domain:** FinTech Security / Anti-Money Laundering (AML) / Privacy-Preserving Federated Graph Learning for Cross-Bank UPI Mule Account Detection
- **Institution & Team Context:** Department of Computer Science & Engineering (Data Science), Vishwakarma Institute of Technology, Pune (AY 2026–2027, Semester I, Group SY-C6; Internal Guide: Prof. Vijaykumar Raghunath Ghule)
- **Core Ethical & Operational Rule:** **Human-in-the-loop only.** FraudMesh never auto-blocks or auto-freezes any customer account. Model outputs are always presented as recommendations; human analysts make the final `Freeze` / `Escalate` / `Dismiss` decision with a mandatory logged rationale.

### 0.2 Objectives & Research-Gap Traceability Matrix
The built system MUST satisfy every objective from the FF No. 180 Synopsis, the 2024–2026 Survey Paper (Research Gaps G1–G6), and the Console Redesign Spec:

| ID | Objective / Research Gap | Concrete Implementation Module | Acceptance Metric / Evidence |
|---|---|---|---|
| **OBJ-1** | Privacy-preserving fraud detection for UPI transactions | Local-only bank transaction graphs; Two-Tier $(\varepsilon, \delta)$-DP; Salted-HMAC / ECDH-PSI cross-bank token linkage | Zero raw PII leaves bank boundary; tunable $\varepsilon$ curve on `/trust` |
| **OBJ-2 / G1** | Detect mule accounts operating across multiple banks (solve siloed detection) | Global federated GraphSAGE/GATv2 + Federation Ring Registry discovering 2-bank and 3+-bank rings | **Cross-Institution Ring Recall** (2-bank & 3+-bank breakdown) + Bank vs. Federation Lens toggle |
| **OBJ-3 / G6** | Multi-bank Digital Twin benchmark simulating real institutional heterogeneity | Hybrid 3-dataset pipeline (**IBM AML** + **PaySim** + **IEEE-CIS** profiles + deterministic synthetic fallback) across 4–6 configurable banks via Dirichlet ($\alpha = 0.5$) split + planted ground-truth rings | Multi-seed 3-arm evaluation (`A_isolated`, `B_fedavg`, `C_fraudmesh_robust_dp`) |
| **OBJ-4** | Train GNNs locally without sharing raw customer data | Per-bank PyTorch Geometric (`PrivateGraphSAGE`, `PrivateGATv2`) with `LayerNorm` and `FocalLoss` | Local-only training loops; only clipped/noised weights cross Flower RPC |
| **OBJ-5 / G3** | Collaborative Federated Learning robust against malicious/careless participants | Flower (`flwr`) server supporting `FedAvg`, `Krum`/`MultiKrum`, and `FedTrimmedAvg` ($\beta = 0.2$) + Byzantine poisoning attack simulator (`signflip`, `label_flip`, `scaled_replacement`) | Poisoning robustness curves showing Krum/TrimmedMean retention vs FedAvg collapse |
| **OBJ-6** | Secure model updates using Opacus Differential Privacy | **Two-Tier DP:** Tier 1 Opacus `PrivacyEngine` (DP-SGD) on decoupled `MLPClassifierHead` + Tier 2 L2 clipping & Gaussian noise (`RDPAccountant`) on shared `GNNBackbone` deltas | Privacy-vs-accuracy sweep across $\varepsilon \in \{1, 2, 4, 8, \infty\}$ |
| **OBJ-7 / G4 / G5** | Ring-level output + XAI grounded in money movement + RAG precedent | 8-step deterministic Ring Discovery + GNNExplainer + SHAP + 9 fixed reason codes + Multi-Provider LLM with Citation Validator + FAISS `all-MiniLM-L6-v2` RAG + **D3 Money Trail** swimlane | 100% cited LLM sentences; Ring Precision/Recall/F1/Purity; <30s analyst triage comprehension |
| **OBJ-8** | Modern web console replacing Streamlit (per Console Spec §15) | React 18 + TypeScript + Vite + Cytoscape.js (`fcose`) + D3 v7 + FastAPI + SSE + immutable decision audit log + Vercel/Render + Docker Compose | Playwright E2E flows pass; Lighthouse Accessibility $\ge 95$; `docker compose up` works offline |

---

## 1. Canonical Monorepo Layout & Pinned Tech Stack

Build the repository using this exact directory tree:

```text
fraudmesh/
├── contract/                      # SINGLE SOURCE OF TRUTH (already provided)
│   ├── CONTRACT_CHANGES.md
│   ├── openapi.yaml               # OpenAPI 3.1.0 specification (14 endpoints)
│   ├── schemas/                   # Draft 2020-12 JSON Schemas
│   │   ├── ring.schema.json
│   │   ├── decision.schema.json
│   │   ├── account.schema.json
│   │   ├── lens.schema.json
│   │   ├── case.schema.json
│   │   └── metrics.schema.json
│   └── sample/                    # Validated contract sample payloads
├── ml/                            # FraudMesh Core (Python 3.11+)
│   ├── pyproject.toml
│   ├── config.py                  # Configurable NUM_BANKS (4-6), alpha=0.5, DP params, thresholds
│   ├── data_prep/
│   │   ├── ingest_ibm_aml.py      # IBM Transactions for AML (HI-Small_Trans.csv) loader
│   │   ├── ingest_paysim.py       # PaySim loader + Dirichlet alpha=0.5 split
│   │   ├── ingest_ieee_profiles.py# IEEE-CIS empirical device/velocity profiler
│   │   ├── synthetic_upi_twin.py  # Zero-download deterministic UPI twin fallback
│   │   ├── ring_injector.py       # Planted ground-truth multi-bank mule topologies
│   │   └── graph_builder.py       # 12 node features + 6 edge features -> PyG Data per bank
│   ├── models/
│   │   ├── gnn.py                 # PrivateGraphSAGE & PrivateGATv2 (LayerNorm, NO BatchNorm)
│   │   ├── losses.py              # FocalLoss + class-weight utilities
│   │   └── dp_engine.py           # Two-Tier Opacus PrivacyEngine + RDPAccountant delta DP
│   ├── federation/
│   │   ├── client.py              # Flower NumPyClient / ClientApp + DP clipping
│   │   ├── strategies.py          # FedAvg, Krum/MultiKrum, FedTrimmedAvg
│   │   ├── poisoning.py           # signflip, label_flip, scaled_replacement attacks
│   │   └── runner.py              # 3-Arm multi-seed benchmark orchestrator -> metrics.json
│   ├── ring_discovery/
│   │   ├── psi_linkage.py         # Salted HMAC-SHA256 / Curve25519 ECDH-PSI token registry
│   │   ├── discovery.py           # 8-step deterministic ring discovery + Louvain ablation
│   │   └── evaluation.py          # Ring Precision, Recall, F1, Purity, Time-to-Detect
│   ├── explainability/
│   │   ├── gnn_shap.py            # PyG Explainer(GNNExplainer) + SHAP -> 9 ReasonType items
│   │   ├── templates.py           # Deterministic plain-language narrative generator
│   │   ├── llm_narrator.py        # Gemini / Anthropic / OpenAI / template adapter
│   │   ├── validator.py           # Zero-hallucination citation, number & entity validator
│   │   └── rag_cases.py           # 200+ seeded closed cases + FAISS all-MiniLM-L6-v2 index
│   ├── export_parquet.py          # Writes contract-compliant *.parquet + metrics.json
│   └── tests/
├── api/                           # FastAPI Backend
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py                # FastAPI app, CORS, RBAC, SSE headers
│   │   ├── config.py              # Settings (DATABASE_URL, DEMO_READ_ONLY, LLM keys)
│   │   ├── schemas_generated.py   # AUTO-GENERATED via datamodel-code-generator
│   │   ├── db.py                  # SQLAlchemy 2.0 (SQLite WAL + PostgreSQL dual support)
│   │   ├── loader.py              # Idempotent Parquet/JSON -> DB loader + sample fallback
│   │   ├── security.py            # Role extraction (analyst | lead | evaluator) & guardrails
│   │   ├── routes/
│   │   │   ├── rings.py           # /api/rings, /api/rings/{id}, /api/rings/{id}/lens, /similar
│   │   │   ├── accounts.py        # /api/accounts/{token} (with cross-bank redaction)
│   │   │   ├── decisions.py       # /api/rings/{id}/decision, /api/decisions (append-only)
│   │   │   ├── cases.py           # /api/cases
│   │   │   ├── metrics.py         # /api/metrics
│   │   │   ├── stream.py          # /api/stream/rings SSE endpoint
│   │   │   └── sim.py             # /api/sim/* evaluator endpoints
│   │   └── services/
│   │       └── live_sim.py        # Runtime synthetic ring injection + poisoning preview
│   └── tests/
├── web/                           # FraudMesh Console (React 18 + TypeScript + Vite)
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html
│   ├── src/
│   │   ├── types/api.generated.ts # AUTO-GENERATED via openapi-typescript
│   │   ├── styles/tokens.css      # Exact §7 CSS custom properties (case-board palette)
│   │   ├── store/useConsoleStore.ts # Zustand state (role, lens, selection, highlight, time)
│   │   ├── api/client.ts          # openapi-fetch client + SSE subscriber
│   │   ├── mocks/                 # MSW handlers powered by contract/sample + expanded 12 rings
│   │   ├── components/
│   │   │   ├── TopNav.tsx
│   │   │   ├── RiskBar.tsx        # Horizontal threshold bar (NO gauges)
│   │   │   ├── BankChip.tsx
│   │   │   ├── TransactionGraph.tsx # Cytoscape.js + cytoscape-fcose compound clusters
│   │   │   ├── MoneyTrail.tsx     # Signature D3 v7 swimlane + dwell tails + playback
│   │   │   ├── EvidencePanel.tsx  # Why / Accounts / Transactions / Similar tabs
│   │   │   ├── AccountDrawer.tsx
│   │   │   └── DecisionBar.tsx    # Fixed equal-weight Freeze / Escalate / Dismiss bar
│   │   ├── pages/
│   │   │   ├── QueuePage.tsx      # /
│   │   │   ├── RingCasePage.tsx   # /rings/:ringId
│   │   │   ├── AccountPage.tsx    # /accounts/:accountId
│   │   │   ├── CasesPage.tsx      # /cases
│   │   │   ├── TrustPage.tsx      # /trust (4 D3/Recharts experiment charts)
│   │   │   └── SimulatePage.tsx   # /simulate (Replay, Inject, Poison, Ground Truth)
│   │   └── tests/
│   └── e2e/                       # Playwright end-to-end & Lighthouse tests
├── data/                          # Raw downloads (gitignored) + processed/*.parquet
├── infra/
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   ├── nginx.conf
│   ├── render.yaml
│   ├── railway.toml
│   └── vercel.json
├── .github/workflows/ci.yml
├── docker-compose.yml
├── .env.example
└── README.md
```

### Pinned Versions & Libraries
- **Python Runtime:** Python `3.11+` (8 GB RAM CPU-compatible by default; CUDA used automatically if present).
- **ML & Graph Stack:** `torch>=2.3`, `torch-geometric>=2.5`, `flwr>=1.11`, `opacus>=1.4`, `shap>=0.45`, `networkx>=3.3`, `python-louvain>=0.16`, `faiss-cpu>=1.8`, `sentence-transformers>=3.0`, `scikit-learn>=1.5`, `pandas>=2.2`, `pyarrow>=16.0`, `cryptography>=42.0`.
- **Backend Stack:** `fastapi>=0.115`, `uvicorn[standard]>=0.30`, `pydantic>=2.7`, `sqlalchemy>=2.0`, `psycopg[binary]>=3.2`, `sse-starlette>=2.1`, `datamodel-code-generator>=0.25`, `pytest>=8.2`, `httpx>=0.27`.
- **Frontend Stack:** `react@^18.3`, `react-dom@^18.3`, `typescript@^5.5`, `vite@^5.4`, `react-router-dom@^6.26`, `@tanstack/react-query@^5.56`, `zustand@^4.5`, `cytoscape@^3.30`, `cytoscape-fcose@^2.2`, `d3@^7.9`, `openapi-fetch@^0.12`, `openapi-typescript@^7.4`, `msw@^2.4`, `tailwindcss@^3.4`, `vitest@^2.0`, `@playwright/test@^1.47`.

---

## 2. Hybrid 3-Dataset Pipeline & Multi-Bank Digital Twin (`ml/data_prep/`)

### 2.1 Why a Hybrid 3-Dataset Pipeline?
1. **IBM Transactions for Anti-Money Laundering (`ealtman2019/ibm-transactions-for-anti-money-laundering-aml`, `HI-Small_Trans.csv`, License: `CDLA-Sharing-1.0`) — Primary Multi-Bank Graph Benchmark:**
   - Contains native multi-bank account-to-account transfers (`Timestamp`, `From Bank`, `Account`, `To Bank`, `Account.1`, `Amount Received`, `Receiving Currency`, `Amount Paid`, `Payment Currency`, `Payment Format`, `Is Laundering`).
   - Embeds real AML topologies (`Fan-Out`, `Fan-In`, `Gather-Scatter`, `Scatter-Gather`, `Cycle`, `Stack`, `Bipartite`, `Random`) spanning multiple banks.
   - **Mapping to Indian UPI Twin:** Group/map IBM bank IDs deterministically modulo `NUM_BANKS` (4–6) into Bank `A (SBI)`, `B (HDFC)`, `C (ICICI)`, `D (PNB)` (plus optional `E (Axis)`, `F (Kotak)`), convert amounts to integer `paise`, and map `Payment Format` (`ACH`, `Wire`, `Cheque`, `Cash`, `Credit Card`) to UPI-analog channels (`P2P`, `P2M`, `TRANSFER`, `CASH_OUT`, `UPI_COLLECT`).
2. **PaySim (`ealaxi/paysim1`, `PS_20174392719_1491204439457_log.csv`, License: `CC BY-SA 4.0`) — Survey Continuity Benchmark:**
   - Reproduces the published 4-bank prototype experiment (`step`, `type`, `amount`, `nameOrig`, `oldbalanceOrg`, `newbalanceOrig`, `nameDest`, `oldbalanceDest`, `newbalanceDest`, `isFraud`).
   - Partition accounts non-IID across `NUM_BANKS` using a **Dirichlet distribution ($\alpha = 0.5$)** so bank fraud rates naturally skew (e.g., from `~0.29%` in Bank C/ICICI to `~4.1%–40%` in Bank B/HDFC on fraud-dense subsets).
   - **Synthetic Cross-Bank Ring Injector (`ring_injector.py`):** Injects labeled 2-bank and 3+-bank mule topologies (`chain`, `fan_out`, `gather_scatter`, `cycle`) with realistic dwell times (`1–15 min`), forwarding ratios (`0.88–0.99`), and known ground-truth ring membership (`ground_truth.true_members`).
3. **IEEE-CIS Fraud Detection (`ieee-fraud-detection`, `train_transaction.csv` + `train_identity.csv`) — Empirical Device & Velocity Calibration:**
   - **Important Structural Constraint:** IEEE-CIS is an e-commerce card transaction table with **no receiver account ID**, so it CANNOT directly form A2A transfer edges.
   - **How FraudMesh Uses IEEE-CIS Legitimately:** Extract empirical fraud vs. benign distributions from `DeviceType`, `DeviceInfo`, `id_01–id_38`, and temporal transaction gaps (`TransactionDT`) to build a calibrated **Device & Behavioral Profile Sampler** (`ingest_ieee_profiles.py`). Assign device hashes to accounts in the Digital Twin such that planted mule accounts sharing controllers across banks exhibit realistic cross-bank device overlap (`SHARED_DEVICE_CROSS_BANK`) matching empirical fraud rates.
4. **Zero-Credential Offline Fallback (`synthetic_upi_twin.py`):**
   - When Kaggle CSVs are not mounted locally (e.g., first-run Docker boot or GitHub Actions CI), automatically generate a deterministic seeded UPI Digital Twin (`50,000` accounts, `350,000` transactions, `4` Dirichlet-skewed banks, `60` planted multi-bank rings across `chain`, `fan_out`, `gather_scatter`, and `cycle` topologies) producing identical schema outputs in under 15 seconds on CPU.

### 2.2 Canonical Feature Engineering (`graph_builder.py`)
Each bank $k \in \{A, B, C, D, [E, F]\}$ constructs its **own isolated PyTorch Geometric `Data` object** containing ONLY its local accounts and local/adjacent edges (never seeing internal transactions between external banks):

- **12 Node Features (`x`, float32, standardized locally per bank):**
  1. `in_degree_log`: $\log(1 + \text{in\_degree})$
  2. `out_degree_log`: $\log(1 + \text{out\_degree})$
  3. `total_in_paise_log`: $\log(1 + \text{total\_in\_paise} / 100)$
  4. `total_out_paise_log`: $\log(1 + \text{total\_out\_paise} / 100)$
  5. `flow_through_ratio`: $\min(2.0, \text{total\_out\_paise} / (\text{total\_in\_paise} + 1))$
  6. `median_dwell_sec_norm`: normalized median time from inbound receipt to next outbound transfer
  7. `velocity_1h_peak`: max transactions in any 1-hour sliding window
  8. `velocity_24h_mean`: mean transactions per 24-hour window
  9. `new_payee_ratio`: fraction of outbound payees contacted only once or within first 48 h
  10. `round_amount_ratio`: fraction of transfers divisible by ₹1,000 (`100_000` paise)
  11. `cross_bank_edge_ratio`: fraction of edges involving an external bank
  12. `cash_out_terminal_flag`: binary indicator if account ends in ATM/CASH_OUT/merchant liquidation

- **6 Edge Attributes (`edge_attr`, float32):**
  1. `amount_paise_log`
  2. `time_since_prev_inflow_sec_norm`
  3. `is_cross_bank` (`0` or `1`)
  4. `channel_one_hot` (compressed index / scalar encoding for `P2P`, `P2M`, `TRANSFER`, `CASH_OUT`, `UPI_COLLECT`)
  5. `is_round_amount` (`0` or `1`)
  6. `is_new_payee` (`0` or `1`)

---

## 3. Federated Graph Learning, Two-Tier Opacus DP & Robust Aggregation (`ml/models/`, `ml/federation/`)

### 3.1 GNN Architecture (`ml/models/gnn.py`)
**CRITICAL OPACUS CONSTRAINT:** Never use `BatchNorm1d` or PyG `BatchNorm` anywhere inside a DP-trained GNN. Cross-sample batch mean/variance couples gradients across samples and triggers Opacus `UnsupportedModuleError`. Always use **`torch.nn.LayerNorm`**.

Split every model cleanly into two decoupled submodules:
1. **`GNNBackbone` (`SAGEConv` default, or `GATv2Conv` optional):**
   - 2 message-passing layers (`in_dim=12 -> hidden=64 -> hidden=64`), each followed by `nn.LayerNorm(64)`, `nn.ReLU()`, residual skip projection, and `nn.Dropout(0.25)`.
   - Outputs 64-dim node embeddings $h_v \in \mathbb{R}^{64}$.
2. **`MLPClassifierHead` (Opacus DP-SGD compatible):**
   - Standard `nn.Linear(64, 32) -> nn.LayerNorm(32) -> nn.ReLU() -> nn.Dropout(0.2) -> nn.Linear(32, 1)` (binary logit for node-level mule probability).
   - Uses **Focal Loss** ($\alpha = 0.75, \gamma = 2.0$) to handle extreme class imbalance (0.29%–4% positive fraud rates).

### 3.2 Two-Tier Differential Privacy Engine (`ml/models/dp_engine.py`)
Opacus cannot directly register per-sample `grad_sampler` hooks over PyG `SAGEConv` neighborhood scatter aggregations. FraudMesh resolves this cleanly with a mathematically sound **Two-Tier DP protocol**:
- **Tier 1 (Head DP-SGD via Opacus):** After computing frozen/mini-batch node embeddings $h_v$ on a local subgraph (`NeighborLoader` batch size 256), wrap `MLPClassifierHead` in `opacus.PrivacyEngine().make_private(...)` with `ModuleValidator.validate(head)`. Opacus performs true per-sample gradient clipping (`max_grad_norm=1.0`) and calibrated Gaussian noise injection (`noise_multiplier` tuned to target $\varepsilon$).
- **Tier 2 (Backbone Update-Level DP):** For shared `GNNBackbone` weight updates $\Delta W_k = W_k^{(t)} - W_{\text{global}}^{(t-1)}$ sent to the Flower server, clip $\|\Delta W_k\|_2 \le C$ (`clipping_norm=1.0`) on the client (matching Flower's `fixedclipping_mod`) and add calibrated Gaussian noise $\mathcal{N}(0, \sigma^2 C^2 I)$, accounting total cumulative $(\varepsilon, \delta)$ composition across federated rounds via Opacus `RDPAccountant` (`delta = 1e-5`).
- Run privacy sweeps across $\varepsilon \in \{1.0, 2.0, 4.0, 8.0, \infty\}$ to generate the `privacy_tradeoff` curve in `metrics.json`.

### 3.3 Flower Federation, Byzantine Strategies & Poisoning Suite (`ml/federation/`)
- Implement Flower (`flwr`) simulation (`start_simulation` / `ServerApp` + `ClientApp`) over `NUM_BANKS` clients for `10–15` rounds.
- **Strategies (`strategies.py`):**
  1. `FedAvg` — weighted average (Arm B naive baseline).
  2. `Krum` / `MultiKrum` — Euclidean distance Byzantine tolerance ($f = 1$ malicious bank).
  3. `FedTrimmedAvg` ($\beta = 0.2$) — coordinate-wise trimmed mean discarding top/bottom extreme updates (Arm C default).
- **Byzantine Malicious Bank Simulator (`poisoning.py`):**
  Designate 1 bank (e.g., Bank `B`) as compromised and support three configurable attacks:
  - `signflip`: $\Delta W_{\text{mal}} = -\lambda \cdot \Delta W_{\text{honest}}$ ($\lambda = 3.0$)
  - `label_flip`: invert local fraud labels $y \leftarrow 1 - y$ prior to local epochs
  - `scaled_replacement`: scale adversarial parameter vector by `10.0` to dominate unweighted/weighted sums.
- **Three-Arm Experimental Benchmark (`runner.py`):**
  Run **3+ random seeds** across identical Dirichlet splits and report mean + std for:
  - **Arm A (`A_isolated`):** Each bank trains locally without federation.
  - **Arm B (`B_fedavg`):** Naive `FedAvg` without DP or robust aggregation.
  - **Arm C (`C_fraudmesh_robust_dp`):** `PrivateGraphSAGE` + Two-Tier DP ($\varepsilon = 4.0$) + `FedTrimmedAvg` / `Krum`.

---

## 4. Privacy-Faithful Cross-Bank Linkage & 8-Step Ring Discovery (`ml/ring_discovery/`)

### 4.1 Privacy-Preserving Linkage Protocol (`psi_linkage.py`)
Raw account IDs and low-risk benign transactions **never leave a bank**.
1. Only accounts whose global model score meets $s_i \ge \tau_{\text{low}} = 0.45$ enter the linkage protocol.
2. Each bank computes a per-round **salted HMAC-SHA256 token** `acc_<12hex>` (and implements an optional Curve25519 **ECDH-PSI** verifier class demonstrating cryptographic intersection of shared external counterparties & device fingerprints without revealing plaintext values).
3. Each bank transmits to the **Federation Ring Registry** ONLY:
   `{token_u, token_v, bank_u, bank_v, amount_bucket, ts_epoch, channel, local_risk_u, local_risk_v, hashed_device_id}` for edges touching an external bank or connecting two accounts with $s \ge \tau_{\text{low}}$.

### 4.2 Deterministic 8-Step Ring Discovery Algorithm (`discovery.py`)
Execute the exact deterministic pipeline over rolling time windows ($W = 24\text{ h}$):
- **Constants:** $\tau_{\text{high}} = 0.80$, $\tau_{\text{low}} = 0.45$, $\Delta_{\max} = 1800\text{ s}$ (30 min), $k_{\text{hops}} = 2$, $\text{min\_size} = 3$, $\text{flow\_floor\_paise} = 1\_000\_000$ (₹10,000), $t_0 = 600\text{ s}$.
1. **SEEDS:** $S_{\text{seed}} = \{i : s_i \ge \tau_{\text{high}}\}$.
2. **CANDIDATES:** Grow from each seed via BFS up to $k_{\text{hops}} = 2$, admitting neighbors with $s_j \ge \tau_{\text{low}}$ along **time-respecting paths** ($t_{\text{out}}(v) > t_{\text{in}}(v)$).
3. **EDGE FILTER:** Retain edge $u \to v$ if mule-like:
   - Pass-through ratio at $v$: $0.85 \le \text{out\_total}(v) / \text{in\_total}(v) \le 1.05$, AND dwell $\text{dwell}(v) = t_{\text{first\_out}}(v) - t_{\text{first\_in}}(v) \le \Delta_{\max}$,
   - OR $u, v$ share a cross-bank hashed device fingerprint (`SHARED_DEVICE_CROSS_BANK`).
4. **COMPONENTS:** Extract weakly connected components on the filtered subgraph $G_S$. If any component exceeds 25 nodes, subdivide using `python-louvain` (`community_louvain.best_partition`) so rings remain human-investigable.
5. **PRUNE:** Drop components with $< 3$ accounts or total moved value $< \text{flow\_floor\_paise}$.
6. **ROLES:** Classify every member deterministically:
   - `entry`: receives external inflow from outside component and has $\text{out\_degree}_{\text{ring}} \ge 1$
   - `branch`: $\text{out\_degree}_{\text{ring}} \ge 2$ (splits funds)
   - `cash_out`: $\text{in\_degree}_{\text{ring}} \ge 1$ and either $\text{out\_degree}_{\text{ring}} = 0$ or terminates in `CASH_OUT` / `P2M`
   - `relay`: remaining pass-through nodes ($\text{in\_degree}_{\text{ring}} \ge 1, \text{out\_degree}_{\text{ring}} = 1$).
7. **SCORE (`ring_risk` $\in [0, 100]$):**
   $$
   \text{ring\_risk} = \operatorname{round}\!\left(100 \cdot \sigma\!\Big(
   1.0 \cdot \bar{s}_{\text{top3}}
   + 1.2 \cdot F_C
   + 0.6 \cdot \ln(1 + V_{\text{INR}} / 10000)
   + 0.8 \cdot b_{\text{norm}}
   + 0.6 \cdot \text{structural\_score}
   + 0.5 \cdot f_{\text{sig\_norm}}
   - 3.0\Big)\right)
   $$
   where $b_{\text{norm}} = 0.0$ (1 bank), $0.5$ (2 banks), $1.0$ ($\ge 3$ banks); $F_C$ = pass-through ratio; `structural_score` rewards low dwell + clean entry→relay→cash_out DAG flow. Expose all 6 terms inside `risk_components`.
8. **EMIT & RANK:** Sort cross-institution rings (`banks_spanned >= 2`) first, then by `ring_risk` descending.

### 4.3 Ring-Level Evaluation (`evaluation.py`)
Match discovered rings $\hat{\mathcal{C}}$ against planted ground-truth rings $\mathcal{C}^*$ using member Jaccard overlap $\ge 0.5$ (and report split by `banks_spanned` = 1, 2, 3+):
- **Cross-Institution Ring Recall** (headline metric)
- **Ring Precision & Ring F1**
- **Member Purity** (mean fraction of discovered ring members belonging to the matched true ring)
- **Median Time-to-Detect** (seconds after final mule hop)
- **Louvain Ablation F1** (pure community detection baseline for Trust Chart 4).

---

## 5. Explainability, Citation-Validated LLM & FAISS RAG (`ml/explainability/`)

### 5.1 GNNExplainer + SHAP Attribution Pipeline (`gnn_shap.py`)
- Run `torch_geometric.explain.Explainer` with `GNNExplainer(epochs=100)` (`node_mask_type='attributes'`, `edge_mask_type='object'`) on each flagged member node in the ring's local subgraph.
- Compute `SHAP` (`GradientExplainer` over the `MLPClassifierHead` embeddings / `KernelExplainer` over the 12 engineered features) to generate `AccountDetail.feature_attributions`.
- Map top edge masks, SHAP features, and ring structural rules into the **fixed 9-code `ReasonType` vocabulary**:
  `RAPID_PASS_THROUGH`, `AMOUNT_SPLITTING`, `NEW_PAYEE_BURST`, `FAN_IN_FAN_OUT`, `ROUND_AMOUNT`, `SHARED_DEVICE_CROSS_BANK`, `DORMANT_REACTIVATION`, `CASH_OUT_TERMINAL`, `RING_TOPOLOGY_MATCH`.
- Each `RingReason` MUST populate concrete numeric `evidence` values and exact `node_ids`, `edge_ids`, and `txn_ids` so clicking "Show on graph" highlights the exact supporting subgraph.

### 5.2 Multi-Provider Grounded LLM + Zero-Hallucination Validator (`llm_narrator.py`, `validator.py`)
- **Provider Selection (`LLM_PROVIDER` env):**
  - `gemini` (`GEMINI_API_KEY`, model `gemini-2.5-flash`)
  - `anthropic` (`ANTHROPIC_API_KEY`, model `claude-3-5-sonnet-latest`)
  - `openai` (`OPENAI_API_KEY`, model `gpt-4o-mini`)
  - `template` (default automatic fallback when no API key is configured or offline)
- **Strict Prompt Contract:** Pass ONLY the `reasons[]` JSON array, `banks[]`, and `window` (never raw customer data or free-form prompt text). Request structured JSON: `{"sentences": [{"sentence": "...", "cites": ["rs_1"]}]}`.
- **Mandatory Citation & Numeric Validator (`validator.py`):**
  Reject LLM output and immediately fall back to `templates.py` if ANY sentence violates:
  1. Empty `cites` or any `reason_id` not present in `ring.reasons`.
  2. Any numeric token in `sentence` that cannot be matched against numbers in the cited `reasons[].evidence` (allowing deterministic unit conversions like `paise -> ₹ / L / K`, `sec -> min`, `ratio -> %`, plus bank count and member count).
  3. Any account token (`acc_...`) or bank code (`Bank X`) mentioned that is not a member/bank of that ring.
- Include explicit adversarial unit tests (`test_validator.py`) feeding invented numbers (`₹99.9L`), uncited sentences, and fabricated bank names and asserting `source == "template"` fallback!

### 5.3 FAISS Closed-Case RAG Store (`rag_cases.py`)
- Generate **220 synthetic closed investigation cases** (`120 confirmed_mule`, `80 false_positive`, `20 escalated_pending` — **never hide false positives**, e.g., legitimate wedding/SME split payments or payroll batches!) with realistic analyst notes and mini `ring_snapshot` graphs.
- Embed canonical case text signatures (`shape_signature + banks + dwell + reasons + analyst_note`) using `sentence-transformers` (`all-MiniLM-L6-v2`, 384-dim L2-normalized vectors) into `faiss.IndexFlatIP`.
- Query top-3 similar cases per ring (`similar_cases[]`). When an analyst submits a new decision via `POST /api/rings/{ring_id}/decision`, append a new `ClosedCase` entry and incrementally add its embedding to the FAISS index!

---

## 6. Parquet Delivery, FastAPI Backend & Persistence (`api/`)

### 6.1 Contract-First Generation & Parquet Contract
- Run `datamodel-codegen` from `contract/openapi.yaml` to produce `api/app/schemas_generated.py`.
- ML pipeline exports `data/processed/`:
  `rings.parquet`, `members.parquet`, `edges.parquet`, `transactions.parquet`, `reasons.parquet`, `cases.parquet`, and `metrics.json`.
- On startup (`api/app/loader.py`), load `data/processed/*` idempotently into the database; if `data/processed/` is absent (e.g., fresh frontend/API smoke test), seed from `contract/sample/` + expanded mock fixture set so the API boots cleanly in `< 2 seconds`.

### 6.2 Dual Database Engine & Immutable Audit Log (`api/app/db.py`)
- **Local / Docker:** `sqlite:///./data/fraudmesh.db` with `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`.
- **Cloud (Render / Railway):** `DATABASE_URL` pointing to managed **PostgreSQL** (`postgresql+psycopg://...`).
- **Immutability Enforcement:** Create database-level triggers (`BEFORE UPDATE ON decisions`, `BEFORE DELETE ON decisions` raising an exception in both SQLite and PostgreSQL) so decisions are **strictly append-only**. Updates to a ring's verdict create a new `Decision` row referencing `supersedes_decision_id`.

### 6.3 API Endpoint Matrix, SSE Anti-Buffering & RBAC
Implement all 14 endpoints matching `contract/openapi.yaml` verbatim:

| Method | Path | Role Required | Response Schema |
|---|---|---|---|
| `GET` | `/api/health` | any | `HealthResponse` |
| `GET` | `/api/rings` | any | `RingListResponse` |
| `GET` | `/api/rings/{ring_id}` | any (`evaluator` for `ground_truth`) | `Ring` |
| `GET` | `/api/rings/{ring_id}/lens` | any | `RingLensView` |
| `GET` | `/api/accounts/{token}` | any | `AccountDetail` |
| `GET` | `/api/rings/{ring_id}/similar` | any | `SimilarCasesResponse` |
| `POST` | `/api/rings/{ring_id}/decision` | `analyst` / `lead` (blocked if `DEMO_READ_ONLY=true`) | `Decision` |
| `GET` | `/api/decisions` | any | `DecisionListResponse` |
| `GET` | `/api/cases` | any | `CaseListResponse` |
| `GET` | `/api/metrics` | any | `TrustMetrics` |
| `GET` | `/api/stream/rings` | any | `text/event-stream` |
| `POST` | `/api/sim/inject-ring` | `evaluator` | `Ring` |
| `POST` | `/api/sim/poison` | `evaluator` | `PoisonToggleResponse` |
| `GET` | `/api/sim/ground-truth/{ring_id}` | `evaluator` | `GroundTruth` |

- **SSE (`GET /api/stream/rings`):** Must set headers `X-Accel-Buffering: no`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, and emit `event: ring_discovered` + `15s` keepalive comments so Render/Nginx never buffers or drops connections.
- **Privacy Enforcement:**
  - `GET /api/rings/{ring_id}/lens?bank=A` MUST hide raw `local_risk`, `transactions`, and `federation_flags` of external bank accounts, replacing non-Bank-A members with `ExternalCounterpartyStub` (`privacy_redacted: true`), and hiding edges whose *both* endpoints lie outside Bank A (`hidden_cross_bank_edges_count`). Compute exact `fragmented_components_count` on the visible subgraph!
  - `GET /api/accounts/{token}?perspective_bank=A`: if the account's `bank != perspective_bank` (and `perspective_bank != 'federation'`), set `privacy_redacted = true` and omit internal-only transactions & SHAP arrays.
- **Public Demo & Evaluator Guardrails:**
  - Read role from `X-FraudMesh-Role` (`analyst` | `lead` | `evaluator`, default `analyst`).
  - `/api/sim/*` routes and populating `ring.ground_truth` require `X-FraudMesh-Role: evaluator` (and matching `X-Evaluator-Token` if `EVALUATOR_SECRET` is set).
  - If `DEMO_READ_ONLY=true` (recommended for public cloud demos), `POST /api/rings/{ring_id}/decision` returns `403` with `{"code": "DEMO_READ_ONLY", "message": "Public demo is read-only.", "next_step": "Run locally via Docker Compose or sign in with an analyst token to save decisions."}` while the frontend displays a non-blocking banner and local sandbox toggle.

---

## 7. FraudMesh Console Frontend Specification (`web/`)

### 7.1 Visual Design System (`web/src/styles/tokens.css`)
**Aesthetic Direction:** Calm, disciplined, evidence-first **Investigator Case-Board**. One memorable bold visualization (**D3 Money Trail**); everything else quiet, precise, and tabular.

```css
:root {
  --paper: #EDF0F4;     /* App canvas (cool fog, never neon dark, never cream) */
  --surface: #FAFBFC;   /* Primary workspace surfaces */
  --ink: #16202E;       /* Primary typography */
  --ink-soft: #5A6677;  /* Secondary metadata */
  --rule: #CDD4DE;      /* 1px hairlines & dividers */
  --alert: #C4234F;     /* Suspicious edges/nodes ONLY (red = suspicious, never decor) */
  --caution: #C77B12;   /* Medium risk */
  --safe: #2F7D6B;      /* Dismissed / low risk */

  /* Muted Institutional Hues (used ONLY for bank clusters, swimlanes, bank chips) */
  --bank-A: #2F6FB0;    /* SBI */
  --bank-B: #7A5BB5;    /* HDFC */
  --bank-C: #1F8A8A;    /* ICICI */
  --bank-D: #B5833A;    /* PNB */
  --bank-E: #6B7F3A;    /* Axis */
  --bank-F: #8A4F6B;    /* Kotak */

  --font-ui: 'Schibsted Grotesk', system-ui, -apple-system, sans-serif;
  --font-narrative: 'Newsreader', Georgia, serif;
  --radius-data: 2px;   /* Tables, inputs, panels */
  --radius-control: 6px;/* Buttons & chips only */
}
```
- **Strictly Forbidden:** Purple/blue SaaS gradient washes, glassmorphism (`backdrop-filter`), identical rounded cards on every element, emoji icons, ALL-CAPS tracked labels over headings, dark-mode hacker neon, speedometer risk gauges.
- **Typography Rules:** Sentence case everywhere. `font-variant-numeric: tabular-nums` on all ₹ amounts, timestamps, and risk scores. Narrative paragraphs and ring summary sentences use `--font-narrative` (`Newsreader`) capped at `< 75ch` line width.

### 7.2 Screens, Components & Synchronized Interaction
All panels share selection/highlight state via **Zustand (`useConsoleStore.ts`)**: `selectedNodeToken`, `selectedEdgeId`, `highlightedReasonId`, `lensBank` (`'federation' | 'A' | ...`), `timeScrubEpoch`, and `groundTruthVisible`.

1. **Top Navigation Bar:** Brand mark (`FraudMesh`), route links (`Queue`, `Closed Cases`, `Trust`, `Simulate`), global **Bank View vs. Federation View** lens selector, role switcher (`Analyst: Asha` / `Lead` / `Evaluator`), and live SSE status dot.
2. **Screen 1 — Ring Queue (`/`):**
   - Header showing count (`"14 rings need review"`), filters (`Bank`, `Risk band`, `Status`, `Min ₹ value`, `Cross-bank only`), sort (`Risk`, `Value`, `Newest`, `Cross-bank first`).
   - Each row represents a **Ring** (not an account): `Ring ID`, horizontal risk bar (`0–100`), member count, bank color chips, ₹ value formatted cleanly (`₹4.2L`), duration (`37 min`), status badge, and Newsreader summary sentence.
   - Live SSE arrivals slide cleanly into the top with a subtle counter chip (no modal popups).
3. **Screen 2 — Ring Case View (`/rings/:ringId` — Primary Investigation Screen):**
   - **Header Strip:** Back to Queue + `Ring R-0412 · risk 87 · 4 accounts · 3 banks · ₹4.2L · 37 min` + Newsreader summary + optional Ground Truth hit/miss overlay badge (when `evaluator` toggles it).
   - **Left Upper — Transaction Graph (`TransactionGraph.tsx`):**
     - `cytoscape` + `cytoscape-fcose` compound parent containers per bank (colored softly with `--bank-X` 10% tint).
     - Node size scaled by risk; ring members outlined; non-ring neighbors (1-hop / 2-hop toggle) faded.
     - Edge width scaled by `total_paise`; suspicious edges solid `--alert` (`#C4234F`); non-suspicious thin grey with distinct dash pattern (never color-only encoding).
     - **Time Scrubber:** Slider scrubbing `window.start` → `window.end` showing edges appearing chronologically.
     - **Lens Fragmentation Banner:** Switching from `Federation view` to `Bank A view` queries `/api/rings/{id}/lens?bank=A`, renders external counterparties as muted `privacy_redacted` stubs, hides external-to-external edges, and displays the plain-language fragmentation banner (*"From Bank A alone this looks like 2 isolated outbound transfers..."*).
     - **Keyboard Graph Navigation:** Arrow keys cycle across ring nodes; `Enter` opens Account Drawer.
   - **Right Upper — Evidence Panel (`EvidencePanel.tsx`):**
     - **Why Tab:** Top 5 reasons by weight, evidence chips (`94%`, `6 min`, `3 accounts`), **"Show on graph"** action highlighting `node_ids` + `edge_ids` across BOTH Graph and Money Trail, transparent `risk_components` breakdown, and the grounded LLM/template narrative labeled `"Written from the model's attributions. Not an independent finding."` with expandable raw attributions.
     - **Accounts Tab:** Role-sorted table (`Entry`, `Relay`, `Branch`, `Cash-out`), risk, local risk, inflow/outflow ₹, dwell, federation cross-bank badge. Clicking opens Account Drawer.
     - **Transactions Tab:** Chronological transfers with time, sender → receiver, ₹, type, flagged status, and plain-language reason chips.
     - **Similar Tab:** Top 3 RAG cases (showing both `confirmed_mule` and `false_positive`), matched tags, analyst closing note, and inline **"Compare shapes"** mini-graph side-by-side!
   - **Full-Width Lower — Signature D3 Money Trail (`MoneyTrail.tsx`):**
     - Horizontal swimlanes (one lane per bank involved, tinted softly with `--bank-X`).
     - X-axis = chronological time (`window.start` to `window.end`).
     - Each account = dot placed at `first_seen` with a **horizontal dwell-time tail** (visualizing receipt → onward transfer gap; clustered short tails make mule pass-through behavior unmistakable in 5 seconds).
     - Each transfer = curved SVG ribbon from sender dot to receiver dot with thickness proportional to `amount_paise` (`--alert` fill for suspicious transfers, outlined grey for normal).
     - **Synchronized Highlighting:** Clicking any ribbon highlights the exact edge/transactions in Cytoscape AND the Transactions table; clicking any dot opens the Account Drawer.
     - **User-Triggered Playback:** Play/Pause button animates money pulses flowing left-to-right across hops (respecting `prefers-reduced-motion`).
   - **Fixed Bottom Decision Bar (`DecisionBar.tsx`):**
     - Plain text: `"Model recommends: Escalate (88% confidence). You decide. Nothing is blocked automatically."`
     - Three **equal-weight** buttons (`Freeze account`, `Escalate to team`, `Dismiss alert`), mandatory reason textarea (`minLength: 10`), and Save button -> toast `"Escalated to team."` + immutable audit record update.
4. **Screen 3 — Account Detail (`/accounts/:accountId` & `AccountDrawer.tsx`):**
   - Plain horizontal threshold Risk Bar (NO gauge), role, bank, SHAP top feature attributions bar chart, local transactions, neighbors, and federation signal badges. Shows clear privacy-redaction notice when inspecting an external bank token under a single-bank lens.
5. **Screen 4 — Closed Cases (`/cases`):**
   - Searchable repository across outcomes (`confirmed_mule`, `false_positive`, `escalated_pending`) and shapes.
6. **Screen 5 — Trust Screen (`/trust`):**
   - Four clean D3/SVG charts driven directly by `GET /api/metrics`, each paired with its single-sentence conclusion from `chart_conclusions`:
     1. **Three-Arm Ring Recall** (`A_isolated` vs `B_fedavg` vs `C_fraudmesh_robust_dp` grouped by 1 / 2 / 3+ banks spanned).
     2. **Byzantine Poisoning Robustness** (`FedAvg` vs `Krum` vs `Trimmed Mean` under malicious bank attacks).
     3. **Privacy-vs-Utility Curve** (Detection PR-AUC & Ring Recall across $\varepsilon = 1, 2, 4, 8, \infty$).
     4. **Ring Discovery Quality & Per-Bank Table** (Precision, Recall, F1, Member Purity, Median Time-to-Detect, Louvain ablation, and Table III per-bank recall uplift).
7. **Screen 6 — Simulate / Evaluator Demo (`/simulate`):**
   - Requires `evaluator` role (selectable via demo role toggle).
   - **Replay Stream Controls:** Start/pause live SSE stream at `0.5x – 10x` speed.
   - **Inject Synthetic Ring:** Choose topology (`gather_scatter`, `chain`, `fan_out`, `cycle`), banks (`2–6`), value, dwell -> calls `POST /api/sim/inject-ring`, pushes ring to live SSE queue in `< 2s`.
   - **Poison Bank Stress Toggle:** Select bank + attack mode (`signflip`, `label_flip`, `scaled_replacement`) -> calls `POST /api/sim/poison`, renders side-by-side FedAvg collapse vs Trimmed Mean stability.
   - **Reveal Ground Truth Toggle:** Overlays true vs false members/misses inside Ring Case View.

---

## 8. Cloud & Local Deployment Architecture (`infra/`, `docker-compose.yml`)

### 8.1 Environment Variables (`.env.example`)
```dotenv
# Backend Database (SQLite WAL locally, PostgreSQL in cloud)
DATABASE_URL=sqlite:///./data/fraudmesh.db
# DATABASE_URL=postgresql+psycopg://user:pass@host:5432/fraudmesh

# Serving & Security
FRAUDMESH_PORT=8000
CORS_ORIGINS=http://localhost:5173,https://fraudmesh-console.vercel.app
DEMO_READ_ONLY=false
EVALUATOR_SECRET=dev-evaluator-key

# ML / Twin Config
NUM_BANKS=4
DIRICHLET_ALPHA=0.5
DP_EPSILON=4.0
AGGREGATION_STRATEGY=trimmed_mean

# Multi-Provider LLM (optional; defaults cleanly to offline deterministic template)
LLM_PROVIDER=template
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
OPENAI_API_KEY=

# Frontend
VITE_API_BASE_URL=http://localhost:8000
VITE_ENABLE_MOCKS=false
```

### 8.2 Deployment Targets
1. **Local One-Command Demo (`docker-compose.yml`):**
   - `api` service (`Dockerfile.api`, Python 3.11-slim, loads `data/processed/` or `contract/sample/`, exposes `:8000`).
   - `web` service (`Dockerfile.web`, Node 20 build -> Nginx static SPA serving `:80` mapped to `localhost:5173`, proxying `/api/*` with `proxy_buffering off;` for SSE).
   - Single `docker compose up --build` command runs completely offline with zero external API keys required.
2. **Cloud Hosting (Vercel/Netlify Frontend + Render/Railway Backend + PostgreSQL):**
   - **Vercel (`infra/vercel.json`):** `{"rewrites": [{"source": "/(.*)", "destination": "/index.html"}]}`. Frontend connects directly to Render/Railway API URL via `VITE_API_BASE_URL` (do NOT proxy long-lived SSE streams through Vercel serverless functions, which enforce 10s–60s execution timeouts).
   - **Render (`infra/render.yaml`):** Web Service running `uvicorn app.main:app --host 0.0.0.0 --port $PORT` connected to a managed PostgreSQL instance (`DEMO_READ_ONLY=true` for safe public jury links).

---

## 9. Multi-Agent Execution Sequence (Agents 0–9)

When executing this specification, run agents in this exact dependency order:

| Order | Agent | Owns | Strict Done Gate |
|---|---|---|---|
| **1** | **Agent 0 (Contract Sync)** | Verify `contract/` schemas; run `datamodel-codegen` -> `api/app/schemas_generated.py` and `openapi-typescript` -> `web/src/types/api.generated.ts`; expand `contract/sample/` to 12 diverse rings + 40 cases | Both generated files compile with zero type errors; all sample JSON validates against Draft 2020-12 schemas |
| **2 (parallel)** | **Agent 1 (Backend API)** | `api/` FastAPI routes, SQLite WAL + PostgreSQL DB, append-only decision triggers, SSE anti-buffering stream, RBAC, Parquet loader, pytest suite | All 14 endpoints covered by `pytest`; `UPDATE/DELETE` on `decisions` raises DB error |
| **2 (parallel)** | **Agent 2 (Web Shell & Queue)** | `web/` Vite+React+TS scaffold, CSS tokens, Zustand store, MSW mock handlers, TopNav, `/` Ring Queue with SSE live insertion | Queue renders 12 rings on MSW mock mode; filters/sorts/keyboard focus work |
| **2 (parallel)** | **Agent 7 (ML Simulation & Ring Discovery)** | `ml/data_prep/`, `ml/models/`, `ml/federation/`, `ml/ring_discovery/`, `ml/export_parquet.py` | Produces valid `*.parquet` + `metrics.json`; runs 3-arm eval + poisoning + DP sweep under 8 GB RAM |
| **3 (parallel)** | **Agent 3 (Cytoscape Graph & Lens)** | `TransactionGraph.tsx`, `fcose` compound bank clusters, time scrubber, Bank vs Federation lens toggle & fragmentation banner | Flipping lens visibly splits cross-bank rings; keyboard arrows move selection |
| **3 (parallel)** | **Agent 4 (D3 Money Trail)** | `MoneyTrail.tsx` custom D3 v7 swimlane, ribbons, dwell tails, synchronized click/hover, user-triggered playback | Legible on 1280 px viewport for 12-account ring; bidirectional highlight syncs with Graph & Table |
| **3 (parallel)** | **Agent 8 (XAI, LLM Validator & RAG)** | `ml/explainability/` (`GNNExplainer` + `SHAP`, 9 reasons, multi-provider LLM, citation/numeric validator, 220-case FAISS index) | 100% of narrative sentences carry valid `cites[]`; adversarial hallucination tests trigger template fallback |
| **4** | **Agent 5 (Evidence, Drawer & Decision Flow)** | `EvidencePanel.tsx`, `AccountDrawer.tsx`, `AccountPage.tsx`, `CasesPage.tsx`, `DecisionBar.tsx` | End-to-end triage -> Show on graph -> Account drawer -> Decision submission persists |
| **5** | **Agent 6 (Trust & Simulate Screens)** | `TrustPage.tsx` (4 charts + conclusions), `SimulatePage.tsx` (Replay, Inject Ring, Poison Bank, Ground Truth overlay) | Inject-ring updates SSE queue in `< 5s`; Trust screen renders real `metrics.json` |
| **6** | **Agent 9 (Integration, Infra & QA)** | Wire ML Parquet output into FastAPI DB; build `docker-compose.yml`, `vercel.json`, `render.yaml`, CI; Playwright E2E + Lighthouse audit | `docker compose up` healthy; all Playwright flows pass; Lighthouse Accessibility $\ge 95$ |

---

## 10. Mandatory Verification & Acceptance Gates

Before declaring the build ready for deployment, the executing AI agent MUST pass all checks:

1. **Contract & Codegen Parity:**
   - `python -m pytest ml/tests api/tests` passes 100% (including `test_validator_rejects_uncited_numbers`, `test_decision_immutability`, `test_lens_privacy_redaction`, `test_ring_discovery_recall`, `test_opacus_layernorm_dp_step`).
2. **Frontend Build & Unit Tests:**
   - `npm run generate:types && npm run typecheck && npm run test` (Vitest) passes with zero warnings or `any` contract escapes.
3. **End-to-End Playwright Suite (`web/e2e/`):**
   - Flow 1: Queue filters -> Open Ring `R-0412` -> Click Why reason `"Show on graph"` -> Click Money Trail ribbon -> Open Account Drawer -> Submit Escalate decision (`reason >= 10 chars`) -> Verify toast & audit log persistence.
   - Flow 2: Toggle `Bank A` lens -> Assert `fragmented_components_count >= 2` banner appears and external accounts show `privacy_redacted` stubs -> Toggle back to `Federation view`.
   - Flow 3: Keyboard-only navigation across Queue -> Graph (`ArrowRight`/`Enter`) -> Decision Bar.
   - Flow 4: `/simulate` -> Inject synthetic 3-bank ring -> Confirm SSE pushes it to Queue; toggle `signflip` poisoning -> Verify FedAvg drop vs Trimmed Mean stability.
   - Flow 5: `/trust` -> Assert all 4 charts & single-sentence conclusions render with valid metrics; verify `prefers-reduced-motion` and Lighthouse Accessibility $\ge 95$.

---

## 11. 4-Minute Jury / Stakeholder Demo Script

1. **Queue (`/`):** Point to a 3-bank ring (`"7 accounts across 3 banks passed ₹4.2L onward within 37 minutes"`). Emphasize that analysts triage **rings**, not raw isolated scores.
2. **Ring Case View (`/rings/:id`):** Walk through the Cytoscape bank clusters, the **D3 Money Trail** dwell tails showing rapid onward movement, and the **Why** tab grounded in GNNExplainer + SHAP + citation-checked narrative.
3. **Lens Toggle (The Aha Moment):** Switch from `Federation view` to `Bank A (SBI) view`. Show the ring collapse into disconnected stubs: *"This is all any single bank can see today under banking secrecy and DPDP."*
4. **Human Decision:** Inspect a `SHARED_DEVICE_CROSS_BANK` badge, compare against a similar FAISS past case, and submit an immutable **Escalate to team** decision with a written rationale (demonstrating zero auto-blocking).
5. **Simulate (`/simulate`):** Inject a live synthetic 3-bank ring and watch it surface via SSE; toggle `signflip` poisoning on Bank B to show naive `FedAvg` collapse while `FedTrimmedAvg` / `Krum` holds.
6. **Trust (`/trust`):** Close on the 3-Arm Cross-Institution Ring Recall chart, Poisoning Robustness chart, and $\varepsilon$-vs-PR-AUC Privacy curve.

---

## 12. FF No. 180 Synopsis Alignment Checklist

Ensure final academic documentation reflects these exact updates from the preliminary synopsis:
- Unified brand: **FraudMesh** (ML Core + Web Analyst Console).
- Dataset benchmark: **IBM Transactions for AML (`HI-Small`) + PaySim (Dirichlet $\alpha = 0.5$) + IEEE-CIS Empirical Device Profiles** (documenting why IEEE-CIS enriches device attributes rather than forming A2A edges).
- Privacy & DP engineering: **LayerNorm** GNN backbone + **Two-Tier Opacus DP** (head DP-SGD + backbone update clipping/noise via `RDPAccountant`) + Salted-hash/ECDH-PSI **Federation Ring Registry**.
- Console stack: **React 18 + TypeScript + Cytoscape.js (`fcose`) + D3 v7 Money Trail + FastAPI + SSE** (replacing Streamlit).
- Explainability & safety: **GNNExplainer + SHAP + 9-code Reason Taxonomy + Zero-Hallucination Citation Validator + FAISS RAG** + strict human-in-the-loop governance.
