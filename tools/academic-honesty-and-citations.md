# Academic Honesty, Reuse Citations & AI Assistance Disclosure

**Course:** SWEG5107 – Software Component Design (AASTU)  
**Group:** Group 5 (6 Members) – **P2: E-Commerce Platform (AbyssiniaMart)**  
**Submission Date:** 28 December 2026

## 1. Data Privacy & Sandbox Compliance
- **Zero real personal data** is stored or processed. All 6 customer accounts, names, addresses, phone numbers, and 58 historical orders are **100% synthetic** and generated deterministically by `scripts/seed-data.mjs`.
- **Zero real money or live payment keys** are used. `payment-adapter` implements sandbox-only mock providers (`chapa-sandbox`, `telebirr-sandbox`, `card-sandbox`).

## 2. Reused Components, Standards & Libraries Cited
1. **Node.js v22 LTS Built-in Modules** (OpenJS Foundation, MIT License):
   - `node:sqlite` (SQLite 3 embedded engine; experimental API in Node 22, run with `--no-warnings`) — isolated database-per-component persistence.
   - `node:crypto` — `scrypt` password hashing, HMAC-SHA256 JWT signing/verification, and `timingSafeEqual` key comparison.
   - `node:http` & `node:zlib` — lightweight HTTP server, reverse proxy, and deflate compression for `.xlsx` export.
   - `node:test` & `node:assert` — unit, integration, and contract-parity test runner.
2. **Python Data Analysis Stack** (BSD/PSF Licenses; CI uses Python 3.12, Colab uses Python 3.10–3.12, local verified on Python 3.14):
   - `pandas` (McKinney et al.) — tabular cleaning, merging, continuous calendar rolling averages, KPI aggregation.
   - `NumPy` — numerical computation and trend fitting (`np.polyfit`).
   - `matplotlib` (and optional `seaborn`) — charts and programmatic UML/workflow diagrams.
   - `python-docx` — programmatic generation of formatted `.docx` project documentation.
3. **Open Standards & Specifications**:
   - **OpenAPI 3.1.0** (Linux Foundation / OpenAPI Initiative) — REST interface contracts (`contracts/openapi.yaml`, 38 paths).
   - **AsyncAPI 3.0.0** (AsyncAPI Initiative) — event-driven contracts (`contracts/asyncapi.yaml`, 7 channels / 14 operations).
   - **PDF 1.4 Specification** (ISO 32000-1 subset) — implemented cleanly in `shared/pdf-writer.js`.
   - **Office Open XML (OOXML / SpreadsheetML)** (ECMA-376) — implemented cleanly in `shared/xlsx-writer.js`.
   - **Docker & Docker Compose** — non-root container packaging specification (`services/*/Dockerfile`, `docker-compose.yml`).
4. **Placeholder Product Photography URLs** — optional Unsplash public demo URLs with automatic local SVG fallback cards (`fallbackImage()` in `app.js`) so the app renders properly offline.

## 3. AI Assistance Disclosure (Per Section 10 Rules)
In compliance with the instructor's rule (*"cite every reused component, library, dataset and tool used, including the AI tools used and what they were used for"*):
- **AI Assistant Used:** Google Antigravity (Gemini)
- **What it was used for:** Architectural scaffolding, microservice boilerplate generation, security hardening and bug fixes, OpenAPI/AsyncAPI contract drafting, unit/integration/contract test authoring, Python analytics notebook generation, and documentation/diagram drafting.
- **Student Responsibility Before Submission:** Each of the 6 group members must thoroughly read, run, understand, commit their assigned component via their own GitHub account on feature branches/PRs, and be able to explain every line of their component's design and code during the 15-minute live presentation.
