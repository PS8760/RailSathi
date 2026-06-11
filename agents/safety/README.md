# RailSathi — Python Safety Agent

Multi-pass, chain-of-thought railway incident assessment service built with **FastAPI** + **Groq** (Llama models). Part of the RailSathi platform.

## Architecture

```
Next.js  →  FastAPI :8001/assess  →  Groq LLMs
         ↘  TypeScript proxy  →  Python agent
```

The service operates as a standalone FastAPI microservice. The Next.js backend either proxies directly to `/assess` or uses the TypeScript `AgentsService` which coordinates with LangGraph and caches results in Prisma.

## 4-Pass Pipeline

| Pass | File | What happens |
|------|------|-------------|
| 0 Pre-classify | `prompts.py:31` | Keyword-based fast rejection of non-incident input |
| 1 Reasoning | `service.py` → `prompts.py` | LLM reasons as *Commander Arjun Singh* — chain-of-thought JSON |
| 2 Synthesis | `service.py` → `prompts.py` | LLM converts reasoning → structured `SafetyReport` JSON |
| 3 Rules | `rules.py` | Deterministic safety policy overrides (mandatory escalation, severity/risk consistency, life-risk enforcement, welfare floor) |
| 4 Enrichment | `enrichment.py` | Resource requirements, cascade risks, temporal context, confidence penalties for media quality |
|  | `sanitizer.py` | Normalises raw LLM output before Pydantic validation (alias mapping, bounds clamping) |

## File Map

```
agents/
├── pyproject.toml           Package configuration & dependencies
├── .env.example             Environment variable template
├── safety/
│   ├── main.py              FastAPI app, routing, rate limiting, caching, lifecycle
│   ├── service.py           4-pass pipeline orchestrator + _fail/_Totals helpers
│   ├── config.py            Pydantic-settings (reads .env from multiple locations)
│   ├── models.py            Pydantic request/response models + enums
│   ├── prompts.py           LLM system prompts, message builders, temporal hints
│   ├── rules.py             Deterministic safety rules engine (8 rules)
│   ├── enrichment.py        Post-rules enrichment (resources, cascade, temporal, penalties)
│   ├── llm_client.py        Async Groq wrapper with retry, fallback, vision fallback
│   ├── sanitizer.py         Raw LLM output normaliser before Pydantic validation
│   ├── __init__.py
│   └── README.md            This file
├── tests/
│   ├── conftest.py          Shared fixtures
│   ├── test_models.py       23 tests
│   ├── test_sanitizer.py    24 tests
│   ├── test_rules.py        20 tests
│   ├── test_enrichment.py   15 tests
│   └── test_llm_client.py   20 tests
├── router.py                Optional APIRouter for external integration
└── service.py                Optional AgentsService for external integration
```

## Setup

```bash
cd agents

# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r safety/requirements.txt

# Install dev dependencies
pip install pytest

# Configure environment
cp .env.example .env
# Edit .env and set GROQ_API_KEY (get free at console.groq.com)
```

## Running

```bash
# Development (hot-reload enabled)
uvicorn safety.main:app --reload --port 8001

# Production
uvicorn safety.main:app --host 0.0.0.0 --port 8001 --workers 2

# From agents/ directory
cd agents && uvicorn safety.main:app --reload
```

The service starts at **http://localhost:8001**.

Interactive API docs: http://localhost:8001/docs

## Testing

```bash
cd agents
python -m pytest tests/ -v
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Service info, version, model list |
| `GET` | `/health` | Liveness check + API key status + cache/rate-limiter stats |
| `POST` | `/assess` | Full 4-pass safety assessment |
| `GET` | `/docs` | Swagger UI |
| `GET` | `/redoc` | ReDoc UI |

### POST /assess

Request body:
```json
{
  "incident": "Fire in Coach B3 at CST Station",
  "image": null,
  "language": "en",
  "modality": "text",
  "modalityExtras": {},
  "currentTime": "2026-06-11T14:30:00+05:30"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "incidentType": "FIRE_INCIDENT",
    "severity": 8,
    "riskCategory": "CRITICAL",
    "impact": "MULTIPLE",
    "urgency": "IMMEDIATE",
    "confidence": 0.82,
    "escalationRequired": true,
    "requiresHumanReview": false,
    "narrativeAnalysis": "EXPERT BRIEFING: ...",
    "affectedPassengers": 500,
    "locationDetails": "...",
    "alertChannels": [...],
    "specificActions": [...],
    "humanWelfareScore": 75.0,
    "immediateLifeRisk": true,
    "resourcesRequired": [...],
    "cascadeRisks": [...],
    "temporalContextLabel": "MORNING_PEAK",
    "isPeakHour": true,
    ...
  },
  "executionInfo": {
    "agentVersion": "3.0.0",
    "modelUsed": "llama-3.1-8b-instant",
    "latencyMs": 2340,
    "tokenUsage": { "prompt": 1200, "completion": 350, "total": 1550 },
    "attemptCount": 1,
    "totalPasses": 4,
    "contextEnrichmentApplied": true
  },
  "ruleOverridesApplied": ["[ESCALATION_MANDATORY_TYPE] ..."],
  "analysisId": "ADV-1a2b3c4d-xy12-1"
}
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GROQ_API_KEY` | — | **Required.** Get free at console.groq.com |
| `GROQ_REASONING_MODEL` | `llama-3.3-70b-versatile` | Reasoning pass model (higher quality) |
| `GROQ_SYNTHESIS_MODEL` | `llama-3.1-8b-instant` | Synthesis pass model (faster, lower cost) |
| `GROQ_VISION_MODEL` | `llama-3.2-11b-vision-preview` | Vision model for image/video inputs |
| `GROQ_FALLBACK_REASONING_MODEL` | `llama-3.1-8b-instant` | Fallback if reasoning model is rate-limited |
| `GROQ_FALLBACK_SYNTHESIS_MODEL` | `llama-3.1-8b-instant` | Fallback if synthesis model is rate-limited |
| `REASONING_TEMPERATURE` | `0.2` | LLM temperature for reasoning |
| `SYNTHESIS_TEMPERATURE` | `0.1` | LLM temperature for synthesis |
| `REASONING_MAX_TOKENS` | `2500` | Max output tokens for reasoning |
| `SYNTHESIS_MAX_TOKENS` | `1200` | Max output tokens for synthesis |
| `LLM_TIMEOUT_SECONDS` | `45.0` | Per-LLM-call timeout |
| `ASSESSMENT_TIMEOUT_SECONDS` | `120.0` | Total pipeline timeout |
| `MAX_RETRIES` | `1` | Max retries per model per pass |
| `BASE_DELAY_MS` | `1000` | Initial retry backoff |
| `MAX_DELAY_MS` | `8000` | Max retry backoff |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Rate limit sliding window |
| `RATE_LIMIT_MAX_REQUESTS` | `200` | Max requests per window |
| `CACHE_TTL_SECONDS` | `10` | Response cache TTL |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Comma-separated allowed origins |
| `PORT` | `8001` | Server port |
| `HOST` | `0.0.0.0` | Server bind address |
| `AGENT_VERSION` | `3.0.0` | Version reported in responses |

The service reads `.env` from `safety/.env` first, then from `railsathi/.env` (parent project). Child values override parent.

## Key Design Decisions

1. **Separate reasoning + synthesis passes**: The reasoning pass produces free-form chain-of-thought as JSON; synthesis converts it to a structured report. This prevents the model from skipping reasoning steps and improves output quality.

2. **Deterministic rules after LLM**: Safety-critical policy (mandatory escalation for fire/medical/security/track damage, severity-risk consistency, life-risk enforcement) is enforced by code, not prompts. This is non-negotiable and fully auditable.

3. **Vision fallback**: If the vision model is unavailable or rejects image content, the system strips images and falls back to text-only with a confidence penalty. No request fails due to transient vision model issues.

4. **JSON extraction with multiple strategies**: The LLM output is parsed via direct JSON parse → fenced code block → braces search. This handles the model's varying output formats robustly.

5. **Configurable via env**: All tuning parameters (models, temperatures, tokens, timeouts, retries) are environment-configurable without code changes.
