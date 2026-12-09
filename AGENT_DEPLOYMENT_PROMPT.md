# FraudMesh — Full-Fledged AI Agent Build & Deployment Prompt

> **How to use:** Copy everything below the horizontal rule and paste it directly to your AI coding/deployment agent (Claude Code, Cursor, Antigravity, Devin, Codex, etc.). Keep `FRAUDMESH_MASTER_AGENT_SPEC.md` and `contract/` in the repository root if running inside `SY_PROJECT`; the prompt is also self-contained if run in a fresh workspace.

---

```text
You are a team of Principal Machine Learning Engineers, Distributed Systems Architects, and Senior Product Engineers. Your mission is to design, implement, thoroughly test, containerize, and deploy the complete, industry-grade **FraudMesh** platform end-to-end—with zero stubs, zero skipped tests, and zero placeholder UI data.

================================================================================
1. WORKSPACE DISCOVERY & CONTRACT GOVERNANCE (READ THIS FIRST)
================================================================================
Before writing application code, inspect the current workspace:
- If `FRAUDMESH_MASTER_AGENT_SPEC.md` and `contract/` (`contract/openapi.yaml`, `contract/schemas/*.schema.json`, `contract/sample/*.json`, `contract/CONTRACT_CHANGES.md`) exist in the repository, treat them as your **frozen, authoritative Single Source of Truth**.
- Generate backend Pydantic v2 models directly from `contract/openapi.yaml` using `datamodel-code-generator` (`api/app/schemas_generated.py`) and frontend TypeScript types using `openapi-typescript` (`web/src/types/api.generated.ts`).
- Do NOT invent field names, rename enum values, or bypass the contract. All monetary amounts MUST be integer `paise` (`1 INR = 100 paise`). All timestamps MUST be ISO-8601 UTC (`...Z`).
- If running in an empty directory without `contract/`, first create the `contract/` schemas and OpenAPI 3.1.0 specification matching the contract rules in Sections 6–8 below, then generate code from them.

================================================================================
2. PROJECT IDENTITY, PROBLEM, RESEARCH GAPS & ALL 7 OBJECTIVES
================================================================================
Project Title:
"FraudMesh: Privacy-Preserving Federated Graph Learning for Cross-Bank Mule Account Detection in UPI using Digital Twin Technology"

Problem Statement:
India's UPI enables instant, irreversible money transfers across banks. Cyber fraudsters exploit money mule networks spanning multiple banks (Bank A -> Bank B -> Bank C) to rapidly layer and cash out stolen funds within minutes. Current per-bank fraud detectors only see isolated single-bank hops and cannot share raw customer/transaction logs due to banking secrecy, RBI guidelines, and the Digital Personal Data Protection (DPDP) Act.

You MUST fulfill every single one of these 7 Core Objectives and solve all 6 Research Gaps (G1–G6):
1. Privacy-preserving fraud detection framework for UPI transactions (local-only graphs, Two-Tier Differential Privacy, salted-HMAC / ECDH-PSI cross-bank linkage; zero raw PII shared).
2. Detect mule accounts operating across multiple banking institutions (global federated GNN + cross-bank Ring Discovery outputting ranked multi-bank rings and Cross-Institution Ring Recall).
3. Build a Digital Twin environment simulating multiple banks (4–6 configurable Indian banks—default 4: Bank A=SBI, Bank B=HDFC, Bank C=ICICI, Bank D=PNB—with Dirichlet alpha=0.5 non-IID partitioning and planted ground-truth cross-bank mule chains).
4. Train Graph Neural Network models locally without sharing raw customer data (PyTorch Geometric `PrivateGraphSAGE` and `PrivateGATv2` trained strictly per bank).
5. Improve collaborative learning through Federated Learning with Byzantine robustness (Flower `flwr` server supporting `FedAvg`, `Krum`/`MultiKrum`, and `FedTrimmedAvg`, plus an adversarial malicious-bank poisoning simulator).
6. Secure model updates using Differential Privacy (Opacus DP-SGD on classifier head + L2 update clipping/Gaussian noise tracked via `RDPAccountant` on GNN encoder deltas, evaluated across tunable epsilon budgets).
7. Generate explainable fraud predictions tied to money movement (PyG `GNNExplainer` + `SHAP` -> fixed 9-reason taxonomy -> citation-validated multi-provider LLM narrative with automatic offline template fallback -> FAISS RAG similar closed cases -> custom investigator console with D3 Money Trail swimlane).

Critical Operational Mandate:
- **Human-in-the-loop ONLY.** FraudMesh NEVER auto-blocks or auto-freezes any account. Model predictions are always recommendations; human analysts decide (`Freeze account`, `Escalate to team`, `Dismiss alert`) with a mandatory >=10-character reason logged in an immutable append-only audit table.

================================================================================
3. REPOSITORY ARCHITECTURE & PINNED STACK
================================================================================
Create this exact monorepo layout:
fraudmesh/
  contract/                  # Frozen JSON Schemas (Draft 2020-12) + openapi.yaml + sample/
  ml/                        # Python 3.11+ ML, FL, DP, Ring Discovery, XAI, RAG
    data_prep/               # Hybrid 3-dataset loaders + synthetic fallback + graph builder
    models/                  # PrivateGraphSAGE, PrivateGATv2 (LayerNorm!), FocalLoss, Two-Tier DP
    federation/              # Flower clients, FedAvg/Krum/FedTrimmedAvg, poisoning attacks, 3-arm runner
    ring_discovery/          # Salted-HMAC / X25519 ECDH-PSI linkage, 8-step ring discovery, ring eval
    explainability/          # GNNExplainer + SHAP, templates, multi-LLM narrator, validator, FAISS RAG
    export_parquet.py        # Outputs data/processed/*.parquet + metrics.json
    tests/
  api/                       # FastAPI + Pydantic v2 + SQLAlchemy 2.0 (SQLite WAL + Postgres) + SSE
    app/
      routes/                # health, rings, accounts, decisions, cases, metrics, stream, sim
      services/              # live_sim (runtime inject-ring & poison simulation)
    tests/
  web/                       # React 18 + TypeScript + Vite + Tailwind + TanStack Query + Zustand
    src/
      styles/tokens.css      # Exact Investigator Case-Board palette & typography
      components/            # TransactionGraph (Cytoscape fcose), MoneyTrail (D3 v7), EvidencePanel, DecisionBar
      pages/                 # /, /rings/:ringId, /accounts/:accountId, /cases, /trust, /simulate
      mocks/                 # MSW handlers for standalone frontend verification
    e2e/                     # Playwright E2E + Lighthouse accessibility check
  data/                      # Raw datasets (gitignored) + data/processed/*.parquet + metrics.json
  infra/                     # Dockerfile.api, Dockerfile.web, nginx.conf, vercel.json, render.yaml, railway.toml
  .github/workflows/ci.yml
  docker-compose.yml
  .env.example
  README.md

================================================================================
4. LEGITIMATE HYBRID 3-DATASET PIPELINE & DIGITAL TWIN (`ml/data_prep/`)
================================================================================
Implement a rigorous, honest dataset pipeline (CPU-friendly for an 8 GB RAM environment, GPU optional):
1. **Primary Multi-Bank Graph Benchmark — IBM Transactions for AML (`HI-Small_Trans.csv`, CDLA-Sharing-1.0):**
   - Ingest `Timestamp`, `From Bank`, `Account`, `To Bank`, `Account.1`, `Amount Received`, `Amount Paid`, `Payment Format`, `Is Laundering`.
   - Map native multi-bank laundering topologies (`Fan-Out`, `Fan-In`, `Gather-Scatter`, `Scatter-Gather`, `Cycle`, `Stack`) deterministically into `NUM_BANKS` (4–6 configurable Indian bank IDs `A..F`), convert amounts to integer `paise`, and map formats to UPI channels (`P2P`, `P2M`, `TRANSFER`, `CASH_OUT`, `UPI_COLLECT`).
2. **Survey Continuity Benchmark — PaySim (`CC BY-SA 4.0`):**
   - Ingest `step`, `type`, `amount`, `nameOrig`, `oldbalanceOrg`, `newbalanceOrig`, `nameDest`, `oldbalanceDest`, `newbalanceDest`, `isFraud`.
   - Partition accounts non-IID across banks using a Dirichlet distribution (`alpha = 0.5`) reproducing real fraud-rate skew across institutions (e.g., low-fraud Bank C ~0.29% vs higher-fraud Bank B).
   - Inject synthetic labeled cross-bank mule chains (`chain`, `fan_out`, `gather_scatter`, `cycle`) with 1–15 min dwell times and 85–100% forwarding ratios as known `ground_truth` rings.
3. **Behavioral & Device Profile Calibration — IEEE-CIS (`train_transaction.csv` + `train_identity.csv`):**
   - IMPORTANT: IEEE-CIS is an e-commerce card dataset with NO receiver account column, so do NOT fabricate raw A2A transfer edges from it.
   - Instead, extract empirical fraud vs. legitimate device/velocity distributions (`DeviceType`, `DeviceInfo`, `id_01–id_38`, temporal bursts) to calibrate realistic cross-bank device fingerprints (`SHARED_DEVICE_CROSS_BANK`) on the Digital Twin.
4. **Deterministic Zero-Credential Synthetic Fallback (`synthetic_upi_twin.py`):**
   - If Kaggle CSVs are absent locally or in CI/Docker, generate a deterministic seeded UPI Digital Twin (`50,000` accounts, `350,000` transactions, `4` Dirichlet-skewed banks, `60` planted ground-truth multi-bank rings) in <15s on CPU so the entire pipeline boots offline.

Feature Engineering (`graph_builder.py`) — Build isolated PyG `Data` objects per bank with:
- **12 Node Features:** `in_degree_log`, `out_degree_log`, `total_in_paise_log`, `total_out_paise_log`, `flow_through_ratio`, `median_dwell_sec_norm`, `velocity_1h_peak`, `velocity_24h_mean`, `new_payee_ratio`, `round_amount_ratio`, `cross_bank_edge_ratio`, `cash_out_terminal_flag`.
- **6 Edge Features:** `amount_paise_log`, `time_since_prev_inflow_sec_norm`, `is_cross_bank`, `channel_encoded`, `is_round_amount`, `is_new_payee`.

================================================================================
5. FEDERATED GNN, TWO-TIER OPACUS DP & ROBUST AGGREGATION (`ml/models/`, `ml/federation/`)
================================================================================
1. **Model (`gnn.py`):**
   - Implement `PrivateGraphSAGE` (default) and `PrivateGATv2` using 2 message-passing layers (`12 -> 64 -> 64`) with **`torch.nn.LayerNorm`** and residual skips.
   - CRITICAL: **NEVER use `BatchNorm` anywhere inside DP-trained GNNs** — Opacus rejects `BatchNorm` because batch statistics couple per-sample gradients.
   - Decouple the model into `GNNBackbone` and `MLPClassifierHead` (`Linear(64,32) -> LayerNorm -> ReLU -> Dropout -> Linear(32,1)`). Train with **Focal Loss** (`alpha=0.75, gamma=2.0`) for severe class imbalance.
2. **Two-Tier Differential Privacy (`dp_engine.py`):**
   - **Tier 1 (Head DP-SGD):** Wrap `MLPClassifierHead` with `opacus.PrivacyEngine` + `ModuleValidator.validate` for true per-sample gradient clipping (`max_grad_norm=1.0`) and Gaussian noise injection.
   - **Tier 2 (Encoder Delta DP):** Clip shared `GNNBackbone` parameter updates (`||Delta W||_2 <= C`) on each client and add calibrated Gaussian noise tracked across rounds via `opacus.accountants.RDPAccountant` (`delta = 1e-5`).
   - Run an explicit privacy sweep across `epsilon in {1.0, 2.0, 4.0, 8.0, inf}` to populate `privacy_tradeoff` in `metrics.json`.
3. **Flower Federation & Poisoning Stress Tests (`federation/`):**
   - Implement Flower (`flwr`) simulation (`10–15` rounds) supporting `FedAvg`, `Krum` / `MultiKrum`, and `FedTrimmedAvg(beta=0.2)`.
   - Implement malicious-bank poisoning simulator (`poisoning.py`) supporting `signflip`, `label_flip`, and `scaled_replacement` attacks on 1 compromised bank (e.g., Bank B).
   - Run a **multi-seed 3-Arm Evaluation (`runner.py`)**:
     - `Arm A (A_isolated)`: Per-bank isolated training (current industry baseline).
     - `Arm B (B_fedavg)`: Naive `FedAvg` (no DP, no robust aggregation).
     - `Arm C (C_fraudmesh_robust_dp)`: FraudMesh (`PrivateGraphSAGE` + Two-Tier DP `epsilon=4.0` + `FedTrimmedAvg` / `Krum`).

================================================================================
6. PRIVACY-FAITHFUL LINKAGE, 8-STEP RING DISCOVERY & GROUNDED XAI/RAG
================================================================================
1. **Privacy-Preserving Cross-Bank Linkage (`psi_linkage.py`):**
   - Only accounts with global score `s_i >= 0.45` enter cross-bank linkage.
   - Compute per-round salted HMAC-SHA256 pseudonymous tokens (`acc_<hex>`) plus an X25519 ECDH-PSI verification utility (`cryptography`). The Federation Ring Registry receives ONLY `{token_u, token_v, bank_u, bank_v, amount_bucket, ts_epoch, channel, local_risk_u, local_risk_v, hashed_device_id}`.
2. **Deterministic 8-Step Ring Discovery (`discovery.py`):**
   - Parameters: `tau_high=0.80`, `tau_low=0.45`, `W=24h`, `delta_max=1800s`, `k_hops=2`, `min_size=3`, `flow_floor_paise=1_000_000`.
   - Steps: (1) Seeds `s >= 0.80` -> (2) Time-respecting `k=2` BFS (`t_out > t_in`, `s >= 0.45`) -> (3) Mule-like edge filter (pass-through `0.85–1.05` & `dwell <= 1800s`, OR cross-bank shared device hash) -> (4) Weakly connected components (subdivide components >25 nodes with Louvain) -> (5) Prune `<3` nodes or below floor -> (6) Role tag (`entry`, `relay`, `branch`, `cash_out`) -> (7) Parametric `ring_risk` (`0–100`, expose all 6 `risk_components`) -> (8) Rank cross-institution rings (`banks_spanned >= 2`) first.
   - Evaluate `Cross-Institution Ring Recall` (split by `1`, `2`, `3+` banks), `Ring Precision`, `Ring F1`, `Member Purity`, `Median Time-to-Detect`, and a pure Louvain ablation baseline.
3. **Explainability, Zero-Hallucination LLM Validator & FAISS RAG (`ml/explainability/`):**
   - Run PyG `Explainer(GNNExplainer)` (`node_mask_type='attributes'`, `edge_mask_type='object'`) + `SHAP` -> map into the **9 fixed `ReasonType` enums**: `RAPID_PASS_THROUGH`, `AMOUNT_SPLITTING`, `NEW_PAYEE_BURST`, `FAN_IN_FAN_OUT`, `ROUND_AMOUNT`, `SHARED_DEVICE_CROSS_BANK`, `DORMANT_REACTIVATION`, `CASH_OUT_TERMINAL`, `RING_TOPOLOGY_MATCH`.
   - Implement multi-provider LLM narrator (`gemini` / `anthropic` / `openai` / `template` automatic offline fallback) returning JSON `sentences[{sentence, cites[]}]`.
   - Build a strict **Zero-Hallucination Validator (`validator.py`)** that rejects LLM output and falls back to deterministic templates if ANY sentence lacks a valid `cites[]` ID, contains any number absent from cited `evidence` (allowing deterministic unit conversions like `paise->INR/L`, `sec->min`, `ratio->%`), or names an out-of-ring account/bank.
   - Generate **220 synthetic closed cases** (`120 confirmed_mule`, `80 false_positive`, `20 escalated_pending` — never hide false positives) indexed in FAISS (`IndexFlatIP` + `sentence-transformers/all-MiniLM-L6-v2`) and update the index live when analysts submit new decisions.
4. **Parquet Export (`export_parquet.py`):**
   - Export `data/processed/{rings,members,edges,transactions,reasons,cases}.parquet` and `data/processed/metrics.json`.

================================================================================
7. FASTAPI BACKEND (`api/`)
================================================================================
- Implement all 14 OpenAPI 3.1 endpoints (`GET /api/health`, `GET /api/rings`, `GET /api/rings/{ring_id}`, `GET /api/rings/{ring_id}/lens`, `GET /api/accounts/{token}`, `GET /api/rings/{ring_id}/similar`, `POST /api/rings/{ring_id}/decision`, `GET /api/decisions`, `GET /api/cases`, `GET /api/metrics`, `GET /api/stream/rings`, `POST /api/sim/inject-ring`, `POST /api/sim/poison`, `GET /api/sim/ground-truth/{ring_id}`).
- Support dual DB: `sqlite:///./data/fraudmesh.db` (WAL mode) locally and PostgreSQL (`DATABASE_URL`) in cloud. Enforce DB-level triggers blocking `UPDATE` or `DELETE` on `decisions` (strictly append-only; new decisions supersede via `supersedes_decision_id`).
- SSE `/api/stream/rings`: set `X-Accel-Buffering: no`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive` + periodic keepalives.
- Privacy enforcement on `/lens?bank=A` and `/accounts/{token}?perspective_bank=A`: hide external account internal transactions/SHAP details, replace external nodes with `ExternalCounterpartyStub` (`privacy_redacted: true`), hide external-to-external edges, and return exact `fragmented_components_count` + fragmentation banner.
- RBAC via `X-FraudMesh-Role` (`analyst | lead | evaluator`) + `X-Evaluator-Token` guard on `/api/sim/*` and `ground_truth`, plus `DEMO_READ_ONLY=true` safe mode returning HTTP 403 structured error on write attempts in public cloud demos.

================================================================================
8. FRAUDMESH CONSOLE FRONTEND (`web/`) — VISUAL CRAFT & INTERACTIVE GRAPHS
================================================================================
Build a React 18 + TypeScript + Vite SPA with an **Investigator Case-Board** aesthetic—calm, museum-grade data journalism meets precision FinTech forensics (think Bloomberg Terminal + NYT Upshot, never generic SaaS):
- **Design Tokens (`tokens.css`):** `--paper: #EDF0F4`, `--surface: #FAFBFC`, `--ink: #16202E`, `--ink-soft: #5A6677`, `--rule: #CDD4DE`, `--alert: #C4234F` (used ONLY for suspicious edges/nodes), `--caution: #C77B12`, `--safe: #2F7D6B`, bank hues `--bank-A: #2F6FB0`, `--bank-B: #7A5BB5`, `--bank-C: #1F8A8A`, `--bank-D: #B5833A`, `--bank-E: #6B7F3A`, `--bank-F: #8A4F6B`.
- **Typography & Editorial Discipline:** `Schibsted Grotesk` (tabular numerals `tabular-nums` on all ₹ amounts, dwell times, and risk scores) + `Newsreader` (for ring summaries & grounded narratives, max `75ch` line width) + `JetBrains Mono` (for account tokens `acc_8f2c...` and edge IDs). Sentence case everywhere. Radii: `2px` data surfaces, `6px` buttons/chips. Generous whitespace (`24px` outer padding, `16px` grid gutters, `1px solid var(--rule)` hairlines). **FORBIDDEN:** purple/blue SaaS gradients, glassmorphism, dark hacker neon, emojis, speedometer gauges, ALL-CAPS tracked labels.
- **Micro-Interactions & Polish:** Geometry-matched skeleton loaders (no generic spinners), smooth `cy.animate()` camera focus when clicking "Show on graph", `380px` slide-over Account Drawer with crisp `1px` border + subtle shadow (`0 8px 30px rgba(22,32,46,0.08)`), tactile hover/active states, and WCAG AA `>= 4.5:1` contrast.
- **Synchronized Store (`useConsoleStore.ts`):** Shared `selectedNodeToken`, `selectedEdgeId`, `highlightedReasonId`, `lensBank`, `timeScrubEpoch`, and `groundTruthVisible`.
- **Pages & Key Visualizations:**
  1. `/` **Ring Queue:** Ranked list of **rings** (not accounts), inline horizontal threshold RiskBar (`0-100` with threshold tick), bank chips, ₹ total, duration, Newsreader 1-line summary, filters (`Bank`, `Risk band`, `Status`, `Min ₹`, `Cross-bank only`), and quiet live SSE counter badge sliding new rings in smoothly.
  2. `/rings/:ringId` **Ring Case View:**
     - **Transaction Graph (`cytoscape` + `cytoscape-fcose`):** Translucent per-bank compound containers (`6%` bank hue tint + `1px` dashed institutional border + floating bank badge), risk-sized nodes with role halos (`entry` / `cash_out`), dash+color-coded edges, 1-hop/2-hop segmented control, floating bottom-left Legend pill, chronological time slider, keyboard navigation (arrow keys + Enter), and the **Bank view vs. Federation view** lens toggle showing visible ring collapse + fragmentation banner.
     - **Evidence Panel:** `Why` (top 5 reasons + evidence chips + "Show on graph" camera-pan links + transparent `risk_components` bar breakdown + attribution-labeled narrative), `Accounts` (role-sorted table), `Transactions`, and `Similar` (top 3 RAG cases incl. false positives + side-by-side "Compare shapes" mini-graph).
     - **Signature D3 Money Trail (`MoneyTrail.tsx`):** Custom D3 v7 horizontal bank swimlanes (`6%` bank tint bands), annotated chronological vertical gridlines, account receipt dots with **dwell-time horizontal tails** (making rapid pass-through visually unmistakable), curved ₹-weighted SVG gradient ribbons (`--alert` when suspicious, dimming unrelated paths to `0.22` opacity on hover), bidirectional click/hover sync with Cytoscape & Transactions table, and user-triggered left-to-right animated packet-dot playback respecting `prefers-reduced-motion`.
     - **Fixed Bottom Decision Bar:** Equal-weight `Freeze account`, `Escalate to team`, `Dismiss alert` buttons, model recommendation text, mandatory >=10-char reason, immutable save + toast.
  3. `/accounts/:accountId` & `AccountDrawer.tsx`: Horizontal threshold risk bar, diverging D3/SVG SHAP feature-attribution bar chart, transactions, neighbors, cross-bank federation badges, and privacy-redaction notice when cross-bank.
  4. `/cases`: Searchable closed-case repository with inline mini-graph shape previews.
  5. `/trust`: 4 publication-grade D3/SVG charts directly from `/api/metrics` (3-Arm Ring Recall with `+-1 std_dev` bands by banks spanned, Poisoning Robustness curves, DP Epsilon Trade-off with hover crosshairs, Discovery Quality + Per-Bank Table III uplift), with direct data labels and a 1-sentence conclusion under each chart.
  6. `/simulate`: Evaluator mode controls for SSE Replay speed (`0.5x–10x`), Live Synthetic Ring Injection, Poisoning Stress Toggle (side-by-side FedAvg vs. Trimmed Mean live bar comparison), and Ground Truth overlay.

================================================================================
9. DEPLOYMENT, CI & MANDATORY VERIFICATION GATES
================================================================================
Deliver complete deployment artifacts and verify everything runs cleanly:
- **Docker Compose (`docker-compose.yml`):** `api` (`Dockerfile.api`) + `web` (`Dockerfile.web` + `nginx.conf` with `proxy_buffering off` on `/api/stream`) booting offline via `docker compose up --build`.
- **Cloud Configs:** `infra/vercel.json` (SPA rewrites; frontend connects directly to FastAPI URL for SSE to avoid serverless timeouts), `infra/render.yaml` & `infra/railway.toml` (FastAPI + managed PostgreSQL + `DEMO_READ_ONLY=true`).
- **GitHub Actions (`.github/workflows/ci.yml`):** Runs schema validation, `pytest`, `openapi-typescript` typecheck, Vitest, Playwright E2E, and Docker build check.
- **Required Tests Before Completion (Run and Pass 100%):**
  1. `ml/tests/`: `test_opacus_layernorm_dp_step`, `test_validator_rejects_uncited_numbers`, `test_ring_discovery_recall`, `test_psi_linkage_no_raw_pii`.
  2. `api/tests/`: All 14 endpoints, `test_decision_immutability` (asserting SQL UPDATE/DELETE fails), `test_lens_privacy_redaction`, `test_evaluator_rbac`, `test_sse_headers`.
  3. `web/` + `web/e2e/`: `npm run generate:types && npm run typecheck && npm run test` (Vitest) + Playwright E2E flows (Queue -> Ring -> Why "Show on graph" -> Money Trail -> Account Drawer -> Decision; Bank Lens fragmentation; Keyboard-only triage; Simulate inject & poison; Trust 4 charts) + Lighthouse Accessibility >= 95.

Start by reading any existing `contract/` and `FRAUDMESH_MASTER_AGENT_SPEC.md` files, plan your execution across the modules cleanly, build the entire codebase, run all automated tests and browser/Docker checks until 100% green, and output exact deployment instructions plus a verification report with observed test results.
```
