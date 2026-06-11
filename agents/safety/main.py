from __future__ import annotations

import asyncio
import hashlib
import logging
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .models import AssessmentRequest, AssessmentResponse
from .service import assess_incident

logger = logging.getLogger("railsathi.agent")


# ── Concurrent rate limiter ─────────────────────────────────────────────

class _RateLimiter:
    def __init__(self, window_seconds: int, max_requests: int) -> None:
        self.window = window_seconds
        self.max = max_requests
        self._windows: dict[str, list[float]] = defaultdict(list)
        self._lock = asyncio.Lock()

    async def is_allowed(self, ip: str) -> tuple[bool, int]:
        async with self._lock:
            now = time.monotonic()
            cutoff = now - self.window
            ts = self._windows[ip]
            self._windows[ip] = [t for t in ts if t > cutoff]
            if len(self._windows[ip]) >= self.max:
                return False, 0
            self._windows[ip].append(now)
            return True, self.max - len(self._windows[ip])

    async def cleanup(self) -> None:
        async with self._lock:
            now = time.monotonic()
            cutoff = now - self.window
            for ip in list(self._windows.keys()):
                self._windows[ip] = [t for t in self._windows[ip] if t > cutoff]
                if not self._windows[ip]:
                    del self._windows[ip]

    @property
    def active_keys(self) -> int:
        return len(self._windows)


_rate_limiter = _RateLimiter(
    window_seconds=settings.rate_limit_window_seconds,
    max_requests=settings.rate_limit_max_requests,
)


# ── Concurrent response cache ──────────────────────────────────────────

class _Cache:
    def __init__(self, ttl_seconds: int) -> None:
        self.ttl = ttl_seconds
        self._store: dict[str, tuple[float, dict]] = {}
        self._lock = asyncio.Lock()

    def _make_key(self, req: AssessmentRequest) -> str:
        parts = [
            req.incident[:200].lower().strip(),
            req.language.value,
            req.modality.value,
        ]
        if req.image:
            img_hash = hashlib.sha256(req.image[:200].encode()).hexdigest()[:16]
            parts.append(img_hash)
        return "|".join(parts)

    async def get(self, req: AssessmentRequest) -> Optional[dict]:
        async with self._lock:
            key = self._make_key(req)
            entry = self._store.get(key)
            if entry is None:
                return None
            ts, data = entry
            if time.monotonic() - ts > self.ttl:
                del self._store[key]
                return None
            return data

    async def set(self, req: AssessmentRequest, data: dict) -> None:
        async with self._lock:
            key = self._make_key(req)
            self._store[key] = (time.monotonic(), data)

    async def cleanup(self) -> None:
        async with self._lock:
            now = time.monotonic()
            for key in list(self._store.keys()):
                ts, _ = self._store[key]
                if time.monotonic() - ts > self.ttl:
                    del self._store[key]

    @property
    def size(self) -> int:
        return len(self._store)


_cache = _Cache(ttl_seconds=settings.cache_ttl_seconds)


# ── Background cleanup task ────────────────────────────────────────────

async def _periodic_cleanup(interval: int = 300) -> None:
    while True:
        await asyncio.sleep(interval)
        await _rate_limiter.cleanup()
        await _cache.cleanup()
        logger.debug("Cleanup: rate_limiter_keys=%d cache_entries=%d", _rate_limiter.active_keys, _cache.size)


# ── Global timeout wrapper ─────────────────────────────────────────────

class AssessmentTimeoutError(Exception):
    pass


async def _run_with_timeout(coro, timeout: float) -> AssessmentResponse:
    try:
        return await asyncio.wait_for(coro, timeout=timeout)
    except asyncio.TimeoutError:
        raise AssessmentTimeoutError(
            f"Assessment exceeded total timeout of {timeout}s"
        )


# ── App lifecycle ──────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(
        "RailSathi Safety Agent v%s starting — vision=%s  text=%s  port=%d",
        settings.agent_version,
        settings.groq_vision_model,
        settings.groq_reasoning_model,
        settings.port,
    )
    if not settings.groq_api_key:
        logger.warning("GROQ_API_KEY is not set — all assessments will fail")

    cleanup_task = asyncio.create_task(_periodic_cleanup())

    yield

    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass
    logger.info("RailSathi Safety Agent shutting down")


# ── FastAPI app ─────────────────────────────────────────────────────────

app = FastAPI(
    title="RailSathi Advanced Safety Agent",
    description="Multi-pass chain-of-thought railway incident assessment API",
    version=settings.agent_version,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


# ── Global exception handlers ──────────────────────────────────────────

@app.exception_handler(AssessmentTimeoutError)
async def timeout_handler(request: Request, exc: AssessmentTimeoutError):
    logger.error("Request timed out: %s", exc)
    return JSONResponse(
        status_code=504,
        content={
            "success": False,
            "error": {"code": "TIMEOUT", "message": str(exc)},
        },
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred"},
        },
    )


# ── Helpers ────────────────────────────────────────────────────────────

def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "127.0.0.1"


# ── Routes ─────────────────────────────────────────────────────────────

@app.get("/", tags=["meta"])
async def root():
    return {
        "service": "RailSathi Advanced Safety Agent",
        "version": settings.agent_version,
        "status": "running",
        "models": {
            "vision": settings.groq_vision_model,
            "reasoning": settings.groq_reasoning_model,
            "synthesis": settings.groq_synthesis_model,
        },
    }


@app.get("/health", tags=["meta"])
async def health():
    return {
        "status": "ok",
        "version": settings.agent_version,
        "api_key_configured": bool(settings.groq_api_key),
        "cache_entries": _cache.size,
        "rate_limiter_active_ips": _rate_limiter.active_keys,
    }


@app.post(
    "/assess",
    response_model=AssessmentResponse,
    status_code=status.HTTP_200_OK,
    tags=["safety"],
    summary="Run a full safety assessment on a railway incident",
)
async def assess(request: Request, body: AssessmentRequest) -> JSONResponse:
    ip = _get_client_ip(request)

    allowed, remaining = await _rate_limiter.is_allowed(ip)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "RATE_LIMITED",
                "message": "Too many requests. Please wait before trying again.",
            },
        )

    cached = await _cache.get(body)
    if cached is not None:
        return JSONResponse(
            content=cached,
            headers={
                "X-Cache": "HIT",
                "X-RateLimit-Remaining": str(remaining),
                "X-Agent-Version": settings.agent_version,
            },
        )

    start = time.monotonic()
    response = await _run_with_timeout(
        assess_incident(body),
        timeout=settings.assessment_timeout_seconds,
    )
    latency_ms = int((time.monotonic() - start) * 1000)

    response_dict = response.model_dump(mode="json")

    if response.success:
        await _cache.set(body, response_dict)

    logger.info(
        "POST /assess  ip=%s  success=%s  latency=%dms  modality=%s  lang=%s",
        ip, response.success, latency_ms, body.modality.value, body.language.value,
    )

    return JSONResponse(
        content=response_dict,
        status_code=200,
        headers={
            "X-Cache": "MISS",
            "X-Latency-Ms": str(latency_ms),
            "X-RateLimit-Remaining": str(remaining),
            "X-Agent-Version": settings.agent_version,
            "X-Reasoning-Ms": str(response.executionInfo.reasoningPassMs if response.executionInfo else 0),
            "X-Synthesis-Ms": str(response.executionInfo.synthesisPassMs if response.executionInfo else 0),
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=False,
        log_level="info",
    )
