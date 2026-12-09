# FraudMesh Contract Governance & Changelog

## Contract-First Rules (Mandatory for All Agents)
1. `contract/openapi.yaml` and `contract/schemas/*.schema.json` are the **single source of truth**.
2. Backend Pydantic v2 models MUST be generated from this contract using `datamodel-code-generator`:
   ```bash
   datamodel-codegen \
     --input contract/openapi.yaml \
     --input-file-type openapi \
     --output api/app/schemas_generated.py \
     --output-model-type pydantic_v2.BaseModel
   ```
3. Frontend TypeScript types MUST be generated from this contract using `openapi-typescript`:
   ```bash
   npx openapi-typescript contract/openapi.yaml -o web/src/types/api.generated.ts
   ```
4. No agent may add, rename, or change a field type in `api/`, `ml/`, or `web/` without updating `contract/` first, re-validating `contract/sample/*.json`, and appending a dated entry below.
5. All monetary fields end with `_paise` (64-bit integer, `1 INR = 100 paise`). All timestamps are ISO-8601 UTC (`Z`).

---

## Changelog

### v1.0.0 — Initial Frozen Contract
- Unified **FraudMesh** naming across ML core, FastAPI backend, and React Console.
- Pinned JSON Schema Draft 2020-12 definitions for `Ring`, `RingSummary`, `Decision`, `AccountDetail`, `RingLensView`, `ClosedCase`, and `TrustMetrics`.
- Pinned OpenAPI 3.1.0 specification covering 14 endpoints including SSE `/api/stream/rings`, privacy-faithful `/api/rings/{ring_id}/lens`, and evaluator-gated `/api/sim/*` routes.
- Added `is_cross_bank`, `latest_decision`, `dataset_provenance`, and `weights_version` fields to preserve full traceability from the 3-dataset ML pipeline to the UI.
