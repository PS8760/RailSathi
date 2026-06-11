from __future__ import annotations

import logging
import time
from typing import Optional

from safety.models import AssessmentRequest, AssessmentResponse, InputModality, Language
from safety.service import assess_incident as safety_assess_incident

logger = logging.getLogger(__name__)

_store: dict[str, dict] = {}
_cache: dict[str, tuple[float, AssessmentResponse]] = {}
CACHE_TTL_S = 180


class AgentsService:
    async def analyze(
        self,
        incident_id: str,
        incident_text: str,
        language: str = "en",
        modality: str = "text",
    ) -> AssessmentResponse:
        cache_key = f"agent-state:{incident_id}"
        cached = _cache.get(cache_key)
        if cached:
            ts, data = cached
            if time.monotonic() - ts < CACHE_TTL_S:
                return data

        request = AssessmentRequest(
            incident=incident_text,
            language=Language(language),
            modality=InputModality(modality),
        )

        response = await safety_assess_incident(request)

        _cache[cache_key] = (time.monotonic(), response)
        _store[incident_id] = response.model_dump(mode="json")

        return response

    async def get_results(self, incident_id: str) -> Optional[dict]:
        data = _store.get(incident_id)
        if data is None:
            return None
        return {"incidentId": incident_id, "assessment": data}
