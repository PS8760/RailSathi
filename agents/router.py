from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException

from service import AgentsService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/agents", tags=["agents"])
service = AgentsService()


@router.post("/analyze")
async def analyze(body: dict):
    incident_id = body.get("incidentId")
    incident_text = body.get("incident")
    language = body.get("language", "en")
    modality = body.get("modality", "text")

    if not incident_id or not incident_text:
        raise HTTPException(status_code=422, detail="incidentId and incident are required")

    response = await service.analyze(incident_id, incident_text, language, modality)
    return response.model_dump(mode="json")


@router.get("/results/{incident_id}")
async def results(incident_id: str):
    data = await service.get_results(incident_id)
    if data is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return data
