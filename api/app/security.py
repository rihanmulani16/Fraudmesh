from __future__ import annotations

from fastapi import Header, HTTPException
from api.app.config import settings


def get_role(x_fraudmesh_role: str | None = Header(default="analyst")) -> str:
    role = (x_fraudmesh_role or "analyst").lower()
    if role not in ("analyst", "lead", "evaluator"):
        return "analyst"
    return role


def require_evaluator(
    x_fraudmesh_role: str | None = Header(default="analyst"),
    x_evaluator_token: str | None = Header(default=None),
) -> str:
    role = get_role(x_fraudmesh_role)
    if role != "evaluator":
        raise HTTPException(
            status_code=403,
            detail={
                "code": "EVALUATOR_REQUIRED",
                "message": "This simulation or ground-truth endpoint requires evaluator role.",
                "next_step": "Switch role header X-FraudMesh-Role to 'evaluator' in the console toolbar.",
            },
        )
    if settings.demo_read_only and settings.evaluator_secret and x_evaluator_token != settings.evaluator_secret:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "EVALUATOR_TOKEN_INVALID",
                "message": "Invalid or missing evaluator token in read-only demo mode.",
                "next_step": "Provide X-Evaluator-Token matching EVALUATOR_SECRET or run locally.",
            },
        )
    return role
