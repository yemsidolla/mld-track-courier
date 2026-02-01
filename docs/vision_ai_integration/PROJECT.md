# Vision AI Platform — Project Overview

A self-hosted Vision AI platform exposing REST APIs for **OCR**, **Document AI**, and **eKYC**. All services are stateless, Dockerized, and configurable via environment variables. Designed to run on CPU (e.g. Mac mini) with optional GPU scaling.

---

## Table of contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Services](#services)
  - [API Gateway](#api-gateway)
  - [OCR Service](#ocr-service)
  - [Document AI Service](#document-ai-service)
  - [eKYC Service](#ekyc-service)
- [Use cases](USE_CASES.md)
- [Project structure](#project-structure)
- [Configuration reference](#configuration-reference)
- [Quick start](#quick-start)
- [API summary](#api-summary)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Production checklist](#production-checklist)
- [Logging and health](#logging-and-health)
- [Related documentation](#related-documentation)

---

## Overview

| Aspect | Description |
|--------|-------------|
| **Purpose** | Single entry point (API Gateway) for text extraction (OCR), document parsing (receipts, invoices, etc.), and identity verification (eKYC). |
| **Stack** | Python, FastAPI, PaddleOCR, Donut/LayoutLM (Document AI), face matching and liveness (eKYC). |
| **Deployment** | Docker Compose; one gateway + three backend services. |
| **Auth** | Optional API key via `X-API-Key` header when `API_KEY` is set. |
| **Config** | All parameters configurable via `.env` (see [Configuration reference](#configuration-reference)). |

---

## Architecture

All external traffic hits the **API Gateway** (port 8000). The gateway handles authentication, request ID tracing, upload size limits, CORS, and forwards to the appropriate backend. Backend services are not exposed directly.

```mermaid
flowchart LR
  subgraph clients [Clients]
    Client[Client]
  end
  subgraph platform [Vision AI Platform]
    GW[API Gateway :8000]
    OCR[OCR Service :8001]
    DOC[Document AI :8002]
    EKYC[eKYC Service :8003]
  end
  Client -->|X-API-Key optional| GW
  GW -->|/ocr| OCR
  GW -->|/document/extract| DOC
  GW -->|/ekyc/verify| EKYC
```

- **Gateway:** Routing, API key auth, `request_id`, logging, upload limit, CORS, async OCR job queue.
- **OCR Service:** PaddleOCR text extraction (sync and async via gateway jobs).
- **Document AI Service:** Hybrid **OCR + NLP** pipeline: OCR → raw_text → Regex → NER → optional Donut fallback. Document types: receipt, invoice, statement, form, delivery, custom. Delivery uses OCR + Regex + NER only; receipt/invoice can use optional Donut fallback.
- **eKYC Service:** ID OCR, face match, liveness.

---

## Services

### API Gateway

| Item | Detail |
|------|--------|
| **Port** | 8000 (mapped to host) |
| **Role** | Single entry point; auth; request forwarding; async OCR job submission and polling. |
| **Code** | [api-gateway/](../api-gateway/) — `app/main.py`, `app/config.py`, `app/routers/`, `app/middleware/`, `app/upload.py`, `app/jobs.py`. |

Key behavior:

- If `API_KEY` is set, all POST requests require `X-API-Key`.
- Upload size limited by `MAX_UPLOAD_BYTES` (default 50 MiB); 413 when exceeded.
- CORS enabled only when `CORS_ORIGINS` is set (comma-separated or `*`).
- Async OCR: `POST /ocr/jobs` returns `job_id`; poll `GET /ocr/jobs/{job_id}` until 200 or 404. Rate-limited with 429 and `Retry-After` when concurrent job limit is reached.

### OCR Service

| Item | Detail |
|------|--------|
| **Port** | 8001 (internal) |
| **Role** | PaddleOCR text extraction from image or PDF. |
| **Code** | [ocr-service/](../ocr-service/) — `app/main.py`, `app/ocr/paddle_ocr.py`, `app/routers/extract.py`. |

Configured via `OCR_DEVICE` (e.g. `cpu` or `gpu`) and optional `MODEL_DIR`.

### Document AI Service

| Item | Detail |
|------|--------|
| **Port** | 8002 (internal) |
| **Role** | Hybrid **OCR + NLP** extraction: OCR (PaddleOCR) → raw_text → Regex → NER (spaCy) → optional Donut fallback. |
| **Code** | [document-ai-service/](../document-ai-service/) — `app/main.py`, `app/pipelines/` (ocr, regex_extractor, ner_extractor, merger, router), `app/services/extraction_service.py`, `app/routers/extract.py`, `app/schemas/document_types.py`. |

**Pipeline:** (1) OCR produces `raw_text` (never null). (2) Regex extractor fills schema fields with confidence 1.0. (3) NER extractor (spaCy) fills addresses, merchants, etc. with confidence 0.7–0.9. (4) Merger picks highest confidence per field. (5) For receipt/invoice, optional Donut fallback (0.5–0.8) when configured. **Document-type routing:** delivery → OCR + Regex + NER only; receipt, invoice → + optional Donut; statement, form, custom → OCR + Regex + NER.

**Config:** `OCR_LANG`, `NER_MODEL` (spaCy), `DOCUMENT_AI_DEVICE`, `MODEL_DIR`; for Donut fallback: `DONUT_MODEL_DELIVERY`, `DONUT_TASK_DELIVERY`.

### eKYC Service

| Item | Detail |
|------|--------|
| **Port** | 8003 (internal) |
| **Role** | ID document OCR, face match (ID vs selfie), liveness. |
| **Code** | [ekyc-service/](../ekyc-service/) — `app/main.py`, `app/ekcy/`, `app/routers/verify.py`. |

Configured via `EKYC_DEVICE` and `MATCH_THRESHOLD`.

---

## Project structure

```
vision-ai-platform/
├── api-gateway/           # Gateway app (FastAPI, auth, routing, OCR jobs)
│   ├── app/
│   │   ├── config.py      # Settings from env
│   │   ├── main.py        # App entry, CORS, routers
│   │   ├── jobs.py        # Async OCR job store and semaphore
│   │   ├── upload.py      # Upload stream with size limit
│   │   ├── clients/       # HTTP clients to backend services
│   │   ├── middleware/    # Auth, logging, error handling
│   │   └── routers/       # ocr, document, ekyc, health
│   ├── Dockerfile
│   └── requirements.txt
├── ocr-service/           # PaddleOCR text extraction
├── document-ai-service/   # Document-type extraction (Donut, etc.)
├── ekyc-service/          # ID OCR, face match, liveness
├── shared/                # Shared Python package (optional)
├── docs/
│   ├── README.md          # Documentation index (start here)
│   ├── PROJECT.md         # This document — architecture, config, deployment
│   ├── INTEGRATION.md     # External API integration guide
│   ├── USE_CASES.md       # When to use OCR / Document AI / eKYC
├── scripts/
│   └── curl_examples.sh   # Example curl commands
├── docker-compose.yml     # Run all services
├── .env.example           # Env template (do not commit .env)
└── README.md              # Quick start and high-level overview
```

---

## Configuration reference

All parameters are set via environment variables, typically in a `.env` file at the repo root (used by Docker Compose). See [.env.example](../.env.example) for a template.

### API Gateway

| Variable | Default | Description |
|----------|---------|-------------|
| `SERVICE_NAME` | `api-gateway` | Service name in logs. |
| `LOG_LEVEL` | `INFO` | Logging level. |
| `API_KEY` | (empty) | If set, POST requests require `X-API-Key`. |
| `OCR_SERVICE_URL` | `http://ocr-service:8001` | OCR service base URL. |
| `DOCUMENT_AI_SERVICE_URL` | `http://document-ai-service:8002` | Document AI base URL. |
| `EKYC_SERVICE_URL` | `http://ekyc-service:8003` | eKYC service base URL. |
| `REQUEST_TIMEOUT` | `60` | Timeout in seconds for backend calls. |
| `MAX_UPLOAD_BYTES` | `52428800` (50 MiB) | Max request body size; 413 when exceeded. |
| `CORS_ORIGINS` | (empty) | Comma-separated origins or `*`; empty = CORS disabled. |
| `OCR_JOB_TTL_SECONDS` | `3600` | Async OCR job TTL (seconds). |
| `OCR_JOBS_MAX_CONCURRENT` | `10` | Max concurrent OCR jobs. |
| `OCR_JOBS_MAX_STORED` | (unset) | Max stored job results (optional). |
| `OCR_JOBS_RETRY_AFTER_SECONDS` | `60` | Seconds in 429 `Retry-After` when job limit reached. |
| `DOCUMENT_JOB_TTL_SECONDS` | `3600` | Async Document AI job TTL (seconds). |
| `DOCUMENT_JOBS_MAX_CONCURRENT` | `10` | Max concurrent Document AI jobs. |
| `DOCUMENT_JOBS_MAX_STORED` | (unset) | Max stored Document AI job results (optional). |
| `DOCUMENT_JOBS_RETRY_AFTER_SECONDS` | `60` | Seconds in 429 `Retry-After` when Document AI job limit reached. |
| `EKYC_JOB_TTL_SECONDS` | `3600` | Async eKYC job TTL (seconds). |
| `EKYC_JOBS_MAX_CONCURRENT` | `10` | Max concurrent eKYC jobs. |
| `EKYC_JOBS_MAX_STORED` | (unset) | Max stored eKYC job results (optional). |
| `EKYC_JOBS_RETRY_AFTER_SECONDS` | `60` | Seconds in 429 `Retry-After` when eKYC job limit reached. |

### OCR Service

| Variable | Default | Description |
|----------|---------|-------------|
| `OCR_DEVICE` | `cpu` | Device for PaddleOCR (e.g. `cpu`, `gpu`). |

### Document AI Service

| Variable | Default | Description |
|----------|---------|-------------|
| `DOCUMENT_AI_DEVICE` | `cpu` | Device for models. |
| `MODEL_DIR` | `/models` | Directory for model weights. |
| `OCR_LANG` | `ch` | PaddleOCR language (e.g. `ch`, `en`); multilingual. |
| `NER_MODEL` | `xx_ent_wiki_sm` | spaCy NER model (e.g. `xx_ent_wiki_sm`, `zh_core_web_sm`, `en_core_web_sm`). Run `python -m spacy download <model>` after install. |
| `DONUT_MODEL_DELIVERY` | (unset) | Fine-tuned Donut model for delivery (e.g. `your-org/donut-base-delivery`). |
| `DONUT_TASK_DELIVERY` | `<s_delivery>` | Task token for Donut fallback (receipt/invoice). |

### eKYC Service

| Variable | Default | Description |
|----------|---------|-------------|
| `EKYC_DEVICE` | `cpu` | Device for inference. |
| `MATCH_THRESHOLD` | `0.6` | Face match threshold in [0, 1]. |

---

## Quick start

```bash
cd vision-ai-platform
cp .env.example .env
# Optionally set API_KEY in .env
docker compose up --build
```

Gateway: **http://localhost:8000**

- Health: `GET http://localhost:8000/health`
- OpenAPI: `GET http://localhost:8000/docs`

---

## API summary

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check. |
| POST | `/ocr` | Sync OCR (image/PDF). |
| POST | `/ocr/jobs` | Submit async OCR job (returns `job_id`). |
| GET | `/ocr/jobs/{job_id}` | Poll async OCR result. |
| POST | `/document/extract` | Document AI extraction (sync). |
| POST | `/document/jobs` | Submit async Document AI job (returns `job_id`). |
| GET | `/document/jobs/{job_id}` | Poll async Document AI result. |
| POST | `/ekyc/verify` | eKYC verify (sync). |
| POST | `/ekyc/jobs` | Submit async eKYC job (returns `job_id`). |
| GET | `/ekyc/jobs/{job_id}` | Poll async eKYC result. |

For request/response schemas, errors, and integration details, see **[INTEGRATION.md](INTEGRATION.md)**.

---

## Local development

Without Docker, run each service with uvicorn and point the gateway at local backend URLs:

```bash
pip install -e shared
cd api-gateway && pip install -r requirements.txt && uvicorn app.main:app --reload
# In other terminals: ocr-service, document-ai-service, ekyc-service on 8001–8003
```

Set `OCR_SERVICE_URL`, `DOCUMENT_AI_SERVICE_URL`, and `EKYC_SERVICE_URL` (e.g. `http://localhost:8001`) when running the gateway alone.

---

## Deployment

- **Docker Compose:** Default; `docker compose up` runs all four services. Gateway exposes 8000; backends are internal.
- **Volumes:** Named volume `models` is used for pre-downloaded model weights (optional).
- **Restart:** All services use `restart: unless-stopped`.
- **Health checks:** Each service has a Docker healthcheck on its `/health` endpoint.

---

## Production checklist

1. **API key** — Set a strong `API_KEY` in `.env` (or secrets manager). Do not use test keys in production.
2. **Logging** — Set `LOG_LEVEL=INFO` or `WARNING`.
3. **HTTPS** — Put the gateway behind a reverse proxy or load balancer that terminates TLS. Do not expose the gateway directly without HTTPS.
4. **Timeouts** — Increase `REQUEST_TIMEOUT` (e.g. 180) if using sync OCR.
5. **OCR jobs** — Tune `OCR_JOB_TTL_SECONDS`, `OCR_JOBS_MAX_CONCURRENT`, `OCR_JOBS_MAX_STORED`, and `OCR_JOBS_RETRY_AFTER_SECONDS` as needed.
6. **Document AI and eKYC jobs** — Similarly tune `DOCUMENT_JOB_*` and `EKYC_JOB_*` (TTL, max concurrent, retry-after) if using async endpoints.
7. **Upload size** — Adjust `MAX_UPLOAD_BYTES` if required.
8. **CORS** — Set `CORS_ORIGINS` only if browser clients on other origins need access.

Do not commit `.env`; it is in [.gitignore](../.gitignore).

---

## Logging and health

- **Logging:** Structured JSON logs with `service`, `request_id`, `endpoint`, `latency_ms`, `status`, `level`, `message`. Errors include stack traces where applicable.
- **Viewing logs:** `docker compose logs api-gateway --tail 100` (or substitute service name).
- **Health:** `GET /health` on gateway (8000) and on each backend (8001, 8002, 8003 when run locally).

---

## Related documentation

| Document | Purpose |
|----------|---------|
| [docs/README.md](README.md) | **Documentation index** — start here. |
| [README.md](../README.md) | Quick start, endpoints table, production summary. |
| [USE_CASES.md](USE_CASES.md) | When to use each service; scenarios and decision guide. |
| [INTEGRATION.md](INTEGRATION.md) | External integration: auth, request/response formats, document types, error codes, retries. |
| [.env.example](../.env.example) | Environment variable template. |
| [scripts/curl_examples.sh](../scripts/curl_examples.sh) | Example curl commands for the API. |
