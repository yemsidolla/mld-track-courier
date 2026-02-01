# Vision AI API — External Integration Guide

This guide explains how to integrate external applications with the Vision AI API. All traffic goes to the **API Gateway**; backend services (OCR, Document AI, eKYC) are internal. **Documentation index:** [README.md](README.md). Architecture and config: [PROJECT.md](PROJECT.md).

---

## Table of contents

- [Vision AI API — External Integration Guide](#vision-ai-api--external-integration-guide)
  - [Table of contents](#table-of-contents)
  - [Quick reference](#quick-reference)
  - [Base URL and environment](#base-url-and-environment)
  - [Authentication](#authentication)
  - [Request limits](#request-limits)
  - [Endpoints overview](#endpoints-overview)
  - [GET /health](#get-health)
  - [POST /ocr (synchronous)](#post-ocr-synchronous)
  - [POST /ocr/jobs and GET /ocr/jobs/{job\_id} (async OCR)](#post-ocrjobs-and-get-ocrjobsjob_id-async-ocr)
    - [POST /ocr/jobs — Submit job](#post-ocrjobs--submit-job)
    - [GET /ocr/jobs/{job\_id} — Poll result](#get-ocrjobsjob_id--poll-result)
  - [POST /document/extract](#post-documentextract)
  - [POST /document/jobs and GET /document/jobs/{job\_id} (async Document AI)](#post-documentjobs-and-get-documentjobsjob_id-async-document-ai)
    - [POST /document/jobs — Submit job](#post-documentjobs--submit-job)
    - [GET /document/jobs/{job\_id} — Poll result](#get-documentjobsjob_id--poll-result)
  - [POST /ekyc/verify](#post-ekycverify)
  - [POST /ekyc/jobs and GET /ekyc/jobs/{job\_id} (async eKYC)](#post-ekycjobs-and-get-ekycjobsjob_id-async-ekyc)
    - [POST /ekyc/jobs — Submit job](#post-ekycjobs--submit-job)
    - [GET /ekyc/jobs/{job\_id} — Poll result](#get-ekycjobsjob_id--poll-result)
  - [Error reference](#error-reference)
  - [Best practices](#best-practices)
  - [Consumer integration: Package tracking app (13-Image-Extract)](#consumer-integration-package-tracking-app-13-image-extract)
  - [OpenAPI and examples](#openapi-and-examples)

---

## Quick reference

| Item | Detail |
|------|--------|
| **Base URL (local)** | `http://localhost:8000` |
| **Auth** | When `API_KEY` is set: send header `X-API-Key: <key>` on all POST requests. |
| **Content type (uploads)** | `multipart/form-data` for all file-upload endpoints. |
| **Max upload size** | Configurable via `MAX_UPLOAD_BYTES` (default 50 MiB). Larger requests return **413**. |
| **OpenAPI** | `GET /openapi.json` — `GET /docs` for Swagger UI. |

---

## Base URL and environment

- **Local:** After `docker compose up`, use `http://localhost:8000`.
- **Staging / production:** Use the base URL provided by your deployment (e.g. `https://vision-api.example.com`). Replace `http://localhost:8000` in examples with that URL.
- **Production checklist:** API key, logging, HTTPS, timeouts — see the [Production](PROJECT.md#production-checklist) section in [PROJECT.md](PROJECT.md).
- **Browser clients:** If you call the API from a different origin, the operator must set `CORS_ORIGINS` (comma-separated origins or `*`). Leave empty to disable CORS.

---

## Authentication

When the gateway is configured with an API key (env `API_KEY`):

- **All POST requests** must include the header: `X-API-Key: <your-api-key>`.
- **GET /health** does not require authentication.
- Missing or invalid key returns **401 Unauthorized**.

If `API_KEY` is not set, POST endpoints accept requests without the header (useful for local development).

**Obtaining a key:** API keys are set server-side (e.g. in `.env`). Contact the platform operator.

---

## Request limits

- **Upload size:** Request body (including all form fields and files) must not exceed `MAX_UPLOAD_BYTES` (default 52,428,800 bytes = 50 MiB). Larger requests receive **413 Payload too large**.
- **File formats:** Supported formats depend on the endpoint (see each endpoint below). Send valid image or PDF bytes; invalid or empty files may result in **400** or **422**.

---

## Endpoints overview

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check; no auth. |
| POST | `/ocr` | OCR text extraction (image or PDF) — **synchronous**; connection open until done. |
| POST | `/ocr/jobs` | Submit **async** OCR job; returns `job_id` (202 or 429). |
| GET | `/ocr/jobs/{job_id}` | Poll async OCR result (202 pending, 200 done/failed, 404 not found). |
| POST | `/document/extract` | Document AI: structured extraction (sync). |
| POST | `/document/jobs` | Submit async Document AI job; returns `job_id` (202 or 429). |
| GET | `/document/jobs/{job_id}` | Poll async Document AI result (202 pending, 200 done/failed, 404 not found). |
| POST | `/ekyc/verify` | eKYC: ID + selfie verification (sync). |
| POST | `/ekyc/jobs` | Submit async eKYC job; returns `job_id` (202 or 429). |
| GET | `/ekyc/jobs/{job_id}` | Poll async eKYC result (202 pending, 200 done/failed, 404 not found). |

---

## GET /health

**Purpose:** Check that the gateway is up. No authentication required.

**Request**

- **Method:** GET
- **Path:** `/health`
- **Body:** None

**Response (200 OK)**

JSON body, for example:

```json
{
  "status": "ok",
  "service": "api-gateway",
  "version": "0.1.0",
  "services": null
}
```

---

## POST /ocr (synchronous)

**Purpose:** Extract text from an image or PDF. The HTTP connection stays open until OCR finishes (often 60–180 seconds). For long-running jobs without holding the connection, use the [async OCR flow](#post-ocrjobs-and-get-ocrjobsjob_id-async-ocr) instead.

**Request**

- **Method:** POST  
- **Path:** `/ocr`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Query parameters:**

  | Name | Required | Description |
  |------|----------|-------------|
  | `lang` | No | `en` (default) or `ch`. Use `en` for English (e.g. labels, tracking numbers), `ch` for Chinese. |

- **Body (form):** One file part (any field name, e.g. `file`, `image`, `image_file`). Image or PDF.

**Response (200 OK)**

```json
{
  "text": "extracted text content",
  "confidence": 0.95
}
```

| Field | Type | Description |
|-------|------|-------------|
| `text` | string | Full extracted text. |
| `confidence` | number | Confidence score in [0, 1]. |

**Errors:** 400 (empty file), 401 (invalid/missing API key), 413 (body too large), 422 (invalid form or no file part), 502 (backend error or timeout).

---

## POST /ocr/jobs and GET /ocr/jobs/{job_id} (async OCR)

**Purpose:** Submit an OCR job and poll for the result. Use this when you do not want to keep a long-lived connection open. The gateway returns immediately with a `job_id`; you poll until the job completes or expires.

### POST /ocr/jobs — Submit job

**Request**

- **Method:** POST  
- **Path:** `/ocr/jobs`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Query:** Optional `lang` — `en` (default) or `ch`.
- **Body (form):** One file part (any field name). Image or PDF.

**Response (202 Accepted)**

Job accepted; OCR runs in the background.

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

- **Location header:** `Location: /ocr/jobs/{job_id}` — use this path for polling.
- **Next step:** Poll `GET /ocr/jobs/{job_id}` until you get **200** (completed or failed) or **404** (job not found or expired).

**Response (429 Too Many Requests)**

Returned when the concurrent job limit is reached.

```json
{
  "detail": "Too many OCR jobs in progress",
  "retry_after_seconds": 60
}
```

- **Retry-After header:** Same value in seconds. The value is configurable by the operator via `OCR_JOBS_RETRY_AFTER_SECONDS`.
- **Client action:** Wait at least `retry_after_seconds` (or use the `Retry-After` header), then retry. Use exponential backoff if you still get 429.

**Errors:** 400 (empty file), 401, 413, 422 (invalid form or no file part), 429 (at capacity), 502.

---

### GET /ocr/jobs/{job_id} — Poll result

**Request**

- **Method:** GET  
- **Path:** `/ocr/jobs/{job_id}`  
- **Headers:** If API key is set, `X-API-Key: <key>` (required for POST; recommended for GET when auth is enabled).

**Response (202 Accepted)** — Job still pending or processing

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

(or `"status": "processing"`). Poll again after a short interval (e.g. 2–5 seconds).

**Response (200 OK)** — Job completed successfully

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "text": "extracted text content",
  "confidence": 0.95
}
```

**Response (200 OK)** — Job failed

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "failed",
  "error": "OCR processing failed: ..."
}
```

**Response (404 Not Found)** — Job not found or expired (jobs are removed after a configurable TTL, e.g. 1 hour).

**Errors:** 401, 404, 502.

---

## POST /document/extract

**Purpose:** Extract structured fields from a document (receipt, invoice, statement, form, delivery, or custom type).

**Request**

- **Method:** POST  
- **Path:** `/document/extract`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Body (form):**

  | Field | Required | Description |
  |-------|----------|-------------|
  | `document_type` | Yes | One of: `receipt`, `invoice`, `statement`, `form`, `delivery`, `custom`. |
  | `file` | Yes | Image or PDF of the document. |
  | `response_schema` | No | JSON string to override the default schema for the document type. |

**Response (200 OK)**

```json
{
  "document_type": "receipt",
  "raw_text": "full OCR text here",
  "fields": {
    "merchant": "Store Name",
    "date": "2024-01-15",
    "total": 29.99
  },
  "confidence": 0.88
}
```

| Field | Type | Description |
|-------|------|-------------|
| `document_type` | string | Echo of the requested (or resolved) type. |
| `raw_text` | string | Full OCR text from the document. **Never null** (empty string if OCR fails). |
| `fields` | object | Key-value map of extracted fields; shape depends on `document_type`. Values may be null if not detected. |
| `confidence` | number | Extraction confidence in [0, 1]. |

**Pipeline:** Document AI uses a **hybrid OCR + NLP** flow: OCR → raw_text → Regex → NER → optional Donut fallback (for receipt/invoice). Vision is used only for OCR; understanding is done on text. See [PROJECT.md](PROJECT.md#document-ai-service).

**Typical fields by document type**

| document_type | Typical fields |
|---------------|----------------|
| receipt | `merchant` (string), `date` (string), `total` (number) |
| invoice | `invoice_number` (string), `date` (string), `total` (number) |
| statement | `account` (string), `balance` (number) |
| form | Varies; generic key-value extraction. |
| delivery | `order_number`, `tracking_number`, `address`, `phone`, `status`, `arrival_date`, `raw_text` (OCR + Regex + NER; multilingual). |
| custom | Varies; use `response_schema` to define expected fields. |

**Errors:** 400 (empty file), 401, 413, 502 (e.g. invalid `document_type` or backend error).

---

## POST /document/jobs and GET /document/jobs/{job_id} (async Document AI)

**Purpose:** Submit a Document AI extraction job and poll for the result. Use when processing many documents or to avoid long-lived connections. TTL and retry-after are configurable via `DOCUMENT_JOB_TTL_SECONDS` and `DOCUMENT_JOBS_RETRY_AFTER_SECONDS`.

### POST /document/jobs — Submit job

**Request**

- **Method:** POST  
- **Path:** `/document/jobs`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Body (form):** Same as sync: `document_type` (required), `file` (required), `response_schema` (optional).

**Response (202 Accepted)**

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

- **Location header:** `Location: /document/jobs/{job_id}`. Poll `GET /document/jobs/{job_id}` until 200 or 404.

**Response (429 Too Many Requests)** — Concurrent job limit reached.

```json
{
  "detail": "Too many Document AI jobs in progress",
  "retry_after_seconds": 60
}
```

- **Retry-After** header (seconds). Wait at least that long before retrying.

**Errors:** 400 (empty file, missing document_type), 401, 413, 429, 502.

### GET /document/jobs/{job_id} — Poll result

**Request**

- **Method:** GET  
- **Path:** `/document/jobs/{job_id}`  

**Response (202 Accepted)** — Job still pending or processing. Body: `{"job_id", "status": "pending"|"processing"}`. Poll again after a short interval.

**Response (200 OK)** — Job completed successfully.

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "document_type": "receipt",
  "raw_text": "full OCR text here",
  "fields": { "merchant": "Store Name", "date": "2024-01-15", "total": 29.99 },
  "confidence": 0.88
}
```

**Response (200 OK)** — Job failed. Body: `{"job_id", "status": "failed", "error": "..."}`.

**Response (404 Not Found)** — Job not found or expired (TTL configurable).

**Errors:** 401, 404, 502.

---

## POST /ekyc/verify

**Purpose:** Verify identity by comparing an ID document image with a selfie; includes face match and optional liveness.

**Request**

- **Method:** POST  
- **Path:** `/ekyc/verify`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Body (form):**

  | Field | Required | Description |
  |-------|----------|-------------|
  | `id_image` | Yes | Image of ID document (e.g. passport, national ID). |
  | `selfie_image` | Yes | Face photo (selfie). |

**Response (200 OK)**

```json
{
  "match": true,
  "score": 0.92,
  "fields": { "name": "...", "id_number": "..." },
  "liveness": true
}
```

| Field | Type | Description |
|-------|------|-------------|
| `match` | boolean | Whether the face in `selfie_image` matches the face on `id_image`. |
| `score` | number | Match score in [0, 1]. |
| `fields` | object | Extracted ID fields (e.g. name, id_number) from the ID image. |
| `liveness` | boolean | Whether liveness checks passed (if applicable). |

**Errors:** 400 (missing or empty `id_image` or `selfie_image`), 401, 413, 502.

---

## POST /ekyc/jobs and GET /ekyc/jobs/{job_id} (async eKYC)

**Purpose:** Submit an eKYC verification job and poll for the result. Use for batch verification or to avoid long-lived connections. TTL and retry-after are configurable via `EKYC_JOB_TTL_SECONDS` and `EKYC_JOBS_RETRY_AFTER_SECONDS`.

### POST /ekyc/jobs — Submit job

**Request**

- **Method:** POST  
- **Path:** `/ekyc/jobs`  
- **Headers:** `Content-Type: multipart/form-data`; if API key is set, `X-API-Key: <key>`.
- **Body (form):** Same as sync: `id_image` (required), `selfie_image` (required).

**Response (202 Accepted)**

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

- **Location header:** `Location: /ekyc/jobs/{job_id}`. Poll `GET /ekyc/jobs/{job_id}` until 200 or 404.

**Response (429 Too Many Requests)** — Concurrent job limit reached.

```json
{
  "detail": "Too many eKYC jobs in progress",
  "retry_after_seconds": 60
}
```

- **Retry-After** header (seconds). Wait at least that long before retrying.

**Errors:** 400 (missing or empty id_image/selfie_image), 401, 413, 429, 502.

### GET /ekyc/jobs/{job_id} — Poll result

**Request**

- **Method:** GET  
- **Path:** `/ekyc/jobs/{job_id}`  

**Response (202 Accepted)** — Job still pending or processing. Body: `{"job_id", "status": "pending"|"processing"}`. Poll again after a short interval.

**Response (200 OK)** — Job completed successfully.

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "match": true,
  "score": 0.92,
  "fields": { "name": "...", "id_number": "..." },
  "liveness": true
}
```

**Response (200 OK)** — Job failed. Body: `{"job_id", "status": "failed", "error": "..."}`.

**Response (404 Not Found)** — Job not found or expired (TTL configurable).

**Errors:** 401, 404, 502.

---

## Error reference

All error responses include a JSON body with a `detail` field (string) describing the issue. When an API key is required, missing or invalid key returns **401**.

| Status | Meaning | Typical cause |
|--------|---------|----------------|
| **400** | Bad request | Empty file; missing required form field (`file`, `document_type`, `id_image`, or `selfie_image`). |
| **401** | Unauthorized | Missing or invalid `X-API-Key` when `API_KEY` is configured. |
| **404** | Not found | `GET /ocr/jobs/{job_id}`, `GET /document/jobs/{job_id}`, or `GET /ekyc/jobs/{job_id}` — job does not exist or has expired. |
| **413** | Payload too large | Request body or file exceeds `MAX_UPLOAD_BYTES` (default 50 MiB). |
| **422** | Unprocessable entity | Invalid `multipart/form-data` (e.g. no file part, wrong form keys). Response `detail` may list form keys received. |
| **429** | Too many requests | `POST /ocr/jobs`, `POST /document/jobs`, or `POST /ekyc/jobs` — concurrent job limit reached. Use `retry_after_seconds` or `Retry-After` header and retry after that delay. |
| **502** | Bad gateway | Backend service (OCR, Document AI, or eKYC) unavailable or timed out. Retry with backoff. |

---

## Best practices

1. **Timeouts**  
   The gateway uses a configurable backend timeout (`REQUEST_TIMEOUT`, default 60s). OCR and eKYC can take several seconds. For OCR, prefer the async flow (`POST /ocr/jobs` + poll) to avoid long-lived connections and timeouts.

2. **Retries**  
   - For **502** and transient failures: use exponential backoff.  
   - For **429** on job endpoints (`POST /ocr/jobs`, `POST /document/jobs`, `POST /ekyc/jobs`): wait at least the time given in `Retry-After` or `retry_after_seconds`, then retry.

3. **Request ID**  
   The gateway assigns a `request_id` and includes it in logs and often in response headers. When reporting issues, include this ID for tracing.

4. **File size**  
   Check your payload size against the configured `MAX_UPLOAD_BYTES` before uploading to avoid **413**.

5. **Auth**  
   If the deployment uses an API key, send `X-API-Key` on every POST (and on GET `/ocr/jobs/{job_id}` if the operator requires it).

---

## Consumer integration: Package tracking app (13-Image-Extract)

The **13-Image-Extract** app in this repo is a consumer of the Vision AI API. It calls the gateway for OCR (or Document AI), parses the result into tracking fields, and persists records. The following describes how the app uses the API and how it handles duplicates.

**Flow**

1. User uploads images via the app’s **POST /api/batches/process** (multipart files, optional `source`).
2. For each image, the backend calls Vision AI **POST /ocr** (or Document AI) and parses the returned text into courier, tracking number, arrived status, receiver, notes.
3. **Deduplication by tracking number:** If the extracted tracking number (normalized: stripped; empty or placeholder `"—"` excluded) already exists in the database, the app **updates** the latest existing record (by `last_modified_at`, then `created_at`) with the new extraction and the new image path. It does **not** create a second record. If no existing record has that tracking number, the app **creates** a new record.
4. Response: `{ batch_id, records }`. Each item in `records` includes the usual record fields plus:
   - **`action`**: `"created"` or `"updated"` so the UI can show “New record” vs “Updated existing record”.
   - **`extractionMethod`**: e.g. `"ocr"` or `"document_ai"` (which pipeline was used).

**Takeaway for integrators:** When building a similar app that calls Vision AI and stores tracking data, deduplicate by tracking number: look up an existing record by normalized tracking; if found, update the latest one instead of creating a new row; otherwise create. Return an `action` per item so the frontend can reflect created vs updated.

---

## OpenAPI and examples

- **OpenAPI spec (JSON):** `GET /openapi.json`  
- **Swagger UI:** `GET /docs`  

Use these for up-to-date request/response schemas and to try the API interactively.

**Example scripts:** [scripts/curl_examples.sh](../scripts/curl_examples.sh) in the repo provides ready-to-run curl examples for health, OCR, document/extract, and ekyc/verify with optional API key.
