from __future__ import annotations

import asyncio
import json
import logging
import random
import re
import time
from dataclasses import dataclass
from typing import Optional

from groq import AsyncGroq, RateLimitError, APIError

from .config import settings

logger = logging.getLogger(__name__)


@dataclass
class LlmResult:
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    attempts: int


def extract_json(raw: str) -> dict:
    text = raw.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fenced:
        try:
            return json.loads(fenced.group(1).strip())
        except json.JSONDecodeError:
            pass

    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            pass

    raise ValueError(f"LLM response is not valid JSON. First 300 chars: {text[:300]}")


def _backoff_seconds(attempt: int) -> float:
    delay_ms = min(settings.base_delay_ms * (2 ** attempt), settings.max_delay_ms)
    jitter = random.uniform(0.5, 1.0)
    return (delay_ms * jitter) / 1000.0


def _is_rate_limit(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        isinstance(exc, RateLimitError)
        or "rate_limit_exceeded" in msg
        or "rate limit" in msg
        or "429" in msg
    )


def _is_decommissioned(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "decommissioned" in msg or "model_decommissioned" in msg


def _is_auth_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "invalid api key" in msg or "401" in msg or "unauthorized" in msg


def _is_overloaded(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "overloaded" in msg or "503" in msg or "service unavailable" in msg


def _is_vision_format_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "content must be a string" in msg or "content must be a non-empty string" in msg


def _has_vision_content(messages: list[dict]) -> bool:
    return any(isinstance(m.get("content"), list) for m in messages)


async def call_llm(
    messages: list[dict],
    model: str,
    temperature: float,
    max_tokens: int,
    label: str = "LLM",
    fallback_model: Optional[str] = None,
    force_json: bool = True,
) -> LlmResult:
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is not configured")

    client = AsyncGroq(api_key=settings.groq_api_key)
    last_exc: Optional[Exception] = None
    used_fallback = False

    models_to_try = [model]
    if fallback_model and fallback_model != model:
        models_to_try.append(fallback_model)

    for model_idx, current_model in enumerate(models_to_try):
        for attempt in range(settings.max_retries + 1):
            try:
                kwargs = dict(
                    model=current_model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                if force_json or current_model == model:
                    kwargs["response_format"] = {"type": "json_object"}
                response = await asyncio.wait_for(
                    client.chat.completions.create(**kwargs),
                    timeout=settings.llm_timeout_seconds,
                )

                content = response.choices[0].message.content or ""
                usage = response.usage

                tag = f"{label}(fallback)" if used_fallback else label
                logger.info(
                    "[%s] OK model=%s tokens=%d attempts=%d",
                    tag, response.model, usage.total_tokens if usage else 0, attempt + 1,
                )

                return LlmResult(
                    content=content.strip(),
                    model=response.model,
                    prompt_tokens=usage.prompt_tokens if usage else 0,
                    completion_tokens=usage.completion_tokens if usage else 0,
                    total_tokens=usage.total_tokens if usage else 0,
                    attempts=(model_idx * (settings.max_retries + 1)) + attempt + 1,
                )

            except Exception as exc:
                last_exc = exc
                is_rl = _is_rate_limit(exc)
                is_dc = _is_decommissioned(exc)
                is_auth = _is_auth_error(exc)
                is_ov = _is_overloaded(exc)

                should_retry = is_rl or is_ov
                should_fallback = is_dc or is_auth or (is_rl and attempt == settings.max_retries)

                if should_fallback and model_idx < len(models_to_try) - 1:
                    logger.warning(
                        "[%s] model=%s failed (%s). Falling back to %s.",
                        label, current_model, type(exc).__name__, models_to_try[model_idx + 1],
                    )
                    used_fallback = True
                    break

                if _is_vision_format_error(exc) and _has_vision_content(messages) and model_idx < len(models_to_try) - 1:
                    logger.warning(
                        "[%s] model=%s rejected vision content. Stripping images and falling back to %s.",
                        label, current_model, models_to_try[model_idx + 1],
                    )
                    messages = _strip_images_from_messages(messages)
                    used_fallback = True
                    break

                if attempt < settings.max_retries and should_retry:
                    delay = _backoff_seconds(attempt) * (2 if is_rl else 1)
                    logger.warning(
                        "[%s] attempt %d/%d on %s failed (%s), retry in %.1fs",
                        label, attempt + 1, settings.max_retries + 1,
                        current_model, str(exc)[:100], delay,
                    )
                    await asyncio.sleep(delay)
                else:
                    logger.error(
                        "[%s] all attempts exhausted on %s. Last error: %s",
                        label, current_model, str(exc)[:200],
                    )

    raise last_exc


@dataclass
class ReasoningCallResult:
    result: LlmResult
    used_vision_fallback: bool


async def call_reasoning(
    messages: list[dict],
    has_image: bool,
) -> ReasoningCallResult:
    model = settings.groq_vision_model if has_image else settings.groq_reasoning_model
    fallback = settings.groq_fallback_reasoning_model

    try:
        result = await call_llm(
            messages=messages,
            model=model,
            temperature=settings.reasoning_temperature,
            max_tokens=settings.reasoning_max_tokens,
            label="REASONING",
            fallback_model=fallback if has_image else None,
            force_json=False,
        )
        return ReasoningCallResult(result=result, used_vision_fallback=False)

    except Exception as exc:
        is_rl_or_dc = _is_rate_limit(exc) or _is_decommissioned(exc) or _is_overloaded(exc)
        is_vf = _is_vision_format_error(exc)

        if has_image and (is_rl_or_dc or is_vf):
            logger.warning(
                "Vision model unavailable (%s). Falling back to text-only reasoning.",
                type(exc).__name__,
            )
            text_messages = _strip_images_from_messages(messages)
            text_messages = _append_vision_fallback_note(text_messages)

            result = await call_llm(
                messages=text_messages,
                model=settings.groq_reasoning_model,
                temperature=settings.reasoning_temperature,
                max_tokens=settings.reasoning_max_tokens,
                label="REASONING_FALLBACK",
                fallback_model=settings.groq_fallback_reasoning_model,
                force_json=False,
            )
            return ReasoningCallResult(result=result, used_vision_fallback=True)

        raise


def _strip_images_from_messages(messages: list[dict]) -> list[dict]:
    cleaned: list[dict] = []
    for msg in messages:
        content = msg.get("content")
        if isinstance(content, list):
            text_parts = [
                block["text"] for block in content
                if isinstance(block, dict) and block.get("type") == "text"
            ]
            cleaned.append({**msg, "content": " ".join(text_parts) if text_parts else ""})
        else:
            cleaned.append(msg)
    return cleaned


def _append_vision_fallback_note(messages: list[dict]) -> list[dict]:
    result = list(messages)
    for i in range(len(result) - 1, -1, -1):
        if result[i].get("role") == "user":
            existing = result[i].get("content", "")
            if isinstance(existing, list):
                existing = " ".join(
                    b["text"] for b in existing
                    if isinstance(b, dict) and b.get("type") == "text"
                )
            note = "\n\nNOTE: Image could not be analyzed (vision model unavailable). Assess based on text description only and reduce confidence accordingly."
            result[i] = {**result[i], "content": str(existing) + note}
            break
    return result
