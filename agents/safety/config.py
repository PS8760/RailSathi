from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_HERE = Path(__file__).parent
_PARENT_ENV = _HERE.parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(_PARENT_ENV), str(_HERE / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ── Groq API ──────────────────────────────
    groq_api_key: str = ""

    # Primary model (best quality, higher token cost)
    groq_reasoning_model: str = "llama-3.3-70b-versatile"
    groq_synthesis_model: str = "llama-3.1-8b-instant"
    groq_vision_model: str = "llama-3.2-11b-vision-preview"

    # Fallback model (lower quality, much higher rate limits)
    groq_fallback_reasoning_model: str = "llama-3.1-8b-instant"
    groq_fallback_synthesis_model: str = "llama-3.1-8b-instant"

    # ── LLM tuning ───────────────────────────
    reasoning_temperature: float = 0.2
    synthesis_temperature: float = 0.1
    reasoning_max_tokens: int = 2500
    synthesis_max_tokens: int = 1200
    llm_timeout_seconds: float = 45.0

    # ── Retry ────────────────────────────────
    max_retries: int = 1
    base_delay_ms: int = 1000
    max_delay_ms: int = 8000

    # ── Rate limiting ────────────────────────
    rate_limit_window_seconds: int = 60
    rate_limit_max_requests: int = 200

    # ── Cache ────────────────────────────────
    cache_ttl_seconds: int = 10

    # ── Server ───────────────────────────────
    port: int = 8001
    host: str = "0.0.0.0"
    agent_version: str = "3.0.0"

    # ── CORS ─────────────────────────────────
    cors_origins: str = "http://localhost:3000,http://localhost:3001,https://railsathi.vercel.app"

    # ── Assessment timeout (total pipeline, seconds) ──
    assessment_timeout_seconds: float = 120.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
