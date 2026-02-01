# Vision AI Platform — Use Cases

This document explains **when** and **why** to use each service: OCR, Document AI, and eKYC. It is aimed at integrators and product owners who need to choose the right endpoint and understand typical scenarios. For API details (request/response formats, auth, errors), see [INTEGRATION.md](INTEGRATION.md).

**In short:** Use **OCR** when you need raw text from images or PDFs. Use **Document AI** when you need structured fields from documents (receipts, invoices, etc.). Use **eKYC** when you need identity verification (face match, liveness, ID extraction).

---

## Table of contents

- [Choosing the right service](#choosing-the-right-service)
- [API Gateway — Use cases](#api-gateway--use-cases)
- [OCR Service — Use cases](#ocr-service--use-cases)
- [Document AI Service — Use cases](#document-ai-service--use-cases)
- [eKYC Service — Use cases](#ekyc-service--use-cases)
- [Related documentation](#related-documentation)

---

## Choosing the right service

| Need | Service | Endpoint(s) |
|------|---------|-------------|
| Raw text from an image or PDF (labels, signs, scanned pages) | OCR | `POST /ocr` (sync) or `POST /ocr/jobs` + `GET /ocr/jobs/{job_id}` (async) |
| Structured fields from a document (receipt, invoice, statement, form, delivery/logistics) | Document AI | `POST /document/extract` (sync) or `POST /document/jobs` + `GET /document/jobs/{job_id}` (async) |
| Identity verification: match face on ID to selfie; liveness; ID fields | eKYC | `POST /ekyc/verify` (sync) or `POST /ekyc/jobs` + `GET /ekyc/jobs/{job_id}` (async) |

For request/response schemas and error handling, see [INTEGRATION.md](INTEGRATION.md).

---

## API Gateway — Use cases

The API Gateway is the **single entry point** for all Vision AI capabilities. You always call the gateway (e.g. `http://localhost:8000`); it handles authentication, rate limiting, request tracing, and forwards to the appropriate backend (OCR, Document AI, or eKYC). Backend services are not exposed directly.

**Use the gateway when:**

- You integrate any Vision AI feature from an external app (web, mobile, backend).
- You need API key protection: set `API_KEY` in config and send `X-API-Key` on requests.
- You need request tracing: the gateway assigns a `request_id` for logs and support.

**Sync vs async OCR (via gateway):**

- **Sync OCR** (`POST /ocr`): The connection stays open until OCR finishes (often 60–180 seconds). Use for quick, single-image requests when you can afford to wait on the same connection.
- **Async OCR** (`POST /ocr/jobs` then poll `GET /ocr/jobs/{job_id}`): Returns immediately with a `job_id`; you poll for the result. Use for large files, batch processing, or when you want to avoid long-lived connections and timeouts. When the concurrent job limit is reached, the gateway returns 429 with `Retry-After`; honor that delay before retrying.

---

## OCR Service — Use cases

OCR (via the gateway) extracts **raw text** from images or PDFs. Use it when you need the text content itself, not structured fields.

**Typical use cases:**

- **Product labels and packaging** — Extract text from labels, barcodes, ingredients, or instructions (e.g. for cataloging, search, compliance).
- **Signs and notices** — Read text from photos of signs, notices, or whiteboards.
- **Scanned pages and PDFs** — Convert scanned documents or PDFs to plain text for search, indexing, or downstream processing.
- **Mixed-language content** — Use query parameter `lang=en` for English (default) or `lang=ch` for Chinese.

**When to use sync vs async:**

- **Sync** (`POST /ocr`): Best for a single, relatively fast image (e.g. one label, one page). Be aware of gateway timeout (`REQUEST_TIMEOUT`); long-running OCR may return 502 if the backend exceeds the timeout.
- **Async** (`POST /ocr/jobs` + poll): Best for large files, multi-page PDFs, or many documents in parallel. Avoids holding a connection open and reduces timeout risk. Poll until status is `completed` or `failed`, or 404 if the job expired.

---

## Document AI Service — Use cases

Document AI (via the gateway) extracts **structured fields** by document type. Use it when you need named fields (e.g. merchant, date, total) for expense apps, accounting, or workflows, rather than raw text.

**Typical use cases:**

- **Receipts** — Extract merchant, date, total, and line items for expense reporting or bookkeeping.
- **Invoices** — Extract invoice number, date, total, vendor for accounts payable or reconciliation.
- **Bank / account statements** — Extract account identifier, balance, transactions for financial dashboards or reconciliation.
- **Delivery / logistics** — Extract order number, tracking number, address, phone, status, arrival date from parcel tracking screens (hybrid OCR + Regex + NER; optional Donut fallback for receipt/invoice).
- **Forms** — Generic key-value extraction from forms (applications, surveys, etc.).
- **Custom document types** — Use `document_type=custom` and optional `response_schema` to define expected fields for your document layout.

**Use Document AI (not OCR) when:**

- You need **fields** (e.g. `merchant`, `total`, `date`) to populate databases, forms, or reports.
- You have a known document type (receipt, invoice, statement, form) and want consistent structure.

**Sync vs async:** Use `POST /document/extract` for a single document when you can wait on the connection. Use `POST /document/jobs` + poll `GET /document/jobs/{job_id}` when processing many documents or to avoid long-lived connections and timeouts; 429 with `Retry-After` when at capacity.

For supported types and typical fields, see [INTEGRATION.md](INTEGRATION.md#post-documentextract).

---

## eKYC Service — Use cases

eKYC (via the gateway) verifies **identity** by comparing an ID document image with a selfie, with optional liveness and ID field extraction.

**Typical use cases:**

- **User onboarding** — Verify that the person opening an account or signing up is the person on the ID (face match + liveness).
- **Compliance (KYC/AML)** — Satisfy identity verification requirements for regulated services (fintech, banking, crypto).
- **Access control** — Grant or deny access based on verified identity (e.g. age verification, restricted content).
- **ID data capture** — Extract name, ID number, and other fields from the ID document for forms or records.

**What the service provides:**

- **Face match** — Whether the face in the selfie matches the face on the ID document (with configurable `MATCH_THRESHOLD`).
- **Liveness** — Whether the selfie is from a live person (when supported).
- **ID fields** — Extracted fields from the ID image (e.g. name, id_number) in the response.

**Sync vs async:** Use `POST /ekyc/verify` for a single verification when you can wait on the connection. Use `POST /ekyc/jobs` + poll `GET /ekyc/jobs/{job_id}` for batch verification or to avoid long-lived connections; 429 with `Retry-After` when at capacity.

For request/response format, see [INTEGRATION.md](INTEGRATION.md#post-ekycverify).

---

## Related documentation

| Document | Purpose |
|----------|---------|
| [README.md](README.md) | Documentation index — start here. |
| [INTEGRATION.md](INTEGRATION.md) | API details: auth, request/response formats, document types, error codes, retries. |
| [PROJECT.md](PROJECT.md) | Architecture, configuration reference, deployment, production checklist. |
| [README.md](../README.md) | Quick start, endpoints table, production summary. |
