# Unified single-container FraudMesh (Frontend + FastAPI + Data)
# Works out of the box on Hugging Face Spaces (port 7860), Railway, Koyeb, and Docker.
FROM node:20-alpine AS web-build
WORKDIR /app
COPY contract /app/contract
COPY web/package.json web/package-lock.json* /app/web/
WORKDIR /app/web
RUN npm install
COPY web /app/web
ENV VITE_API_BASE_URL=""
RUN npm run generate:types && npm run build

FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860 \
    CORS_ORIGINS="*" \
    DEMO_READ_ONLY="false" \
    LLM_PROVIDER="template"

RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*

COPY api/requirements.txt /app/api/requirements.txt
RUN pip install --no-cache-dir -r /app/api/requirements.txt

COPY contract /app/contract
COPY api /app/api
COPY data/processed /app/data/processed
COPY --from=web-build /app/web/dist /app/web/dist

EXPOSE 7860
CMD ["sh", "-c", "uvicorn api.app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
