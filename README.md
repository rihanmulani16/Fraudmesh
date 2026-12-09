# FraudMesh — Privacy-Preserving Federated Graph Learning for Cross-Bank Mule Account Detection

FraudMesh detects cross-bank UPI money-mule rings without pooling raw customer data across institutions.

## Architecture
- `contract/`: Frozen OpenAPI 3.1.0 + JSON Schema Draft 2020-12 Single Source of Truth (`datamodel-code-generator` + `openapi-typescript`).
- `ml/`: Hybrid 3-dataset pipeline (**IBM AML**, **PaySim** Dirichlet α=0.5, **IEEE-CIS** empirical device profiles + offline synthetic twin), `PrivateGraphSAGE`/`GATv2` (`LayerNorm` + `FocalLoss`), Two-Tier Opacus DP, Flower (`FedAvg`, `Krum`, `FedTrimmedAvg`), Byzantine poisoning simulator, DH-PSI linkage, 8-step Ring Discovery, `GNNExplainer` + `SHAP`, citation-validated LLM/templates, and FAISS closed-case RAG.
- `api/`: FastAPI + SQLAlchemy 2.0 (SQLite WAL locally / PostgreSQL in cloud), append-only immutable `decisions` triggers, SSE live stream (`X-Accel-Buffering: no`), privacy-faithful `/lens` projection, and evaluator simulation routes.
- `web/`: React 18 + TypeScript + Vite Investigator Case-Board Console with `cytoscape-fcose` bank clusters, Bank vs. Federation lens toggle, D3 Money Trail swimlanes, Trust evaluation charts, and Simulate mode.
- `infra/` & `docker-compose.yml`: Offline Docker Compose + Vercel + Render/Railway deployment manifests.

## Quick Start
```bash
# 1. Run ML pipeline & export data/processed/*.parquet + metrics.json
python -m ml.export_parquet

# 2. Start FastAPI backend
cd api && uvicorn app.main:app --reload --port 8000

# 3. Start FraudMesh Console
cd web && npm install && npm run dev
```

Or boot everything offline with one command:
```bash
docker compose up --build
```
