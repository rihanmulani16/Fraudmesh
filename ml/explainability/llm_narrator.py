from __future__ import annotations

import json
import os
import urllib.request
from typing import Optional

from ml.explainability.templates import build_template_narrative
from ml.explainability.validator import validate_narrative


def generate_grounded_narrative(ring: dict, provider: Optional[str] = None) -> dict:
    """
    Generate analyst narrative via configured LLM provider (gemini | anthropic | openai | template),
    strictly validated against ring.reasons with zero-hallucination template fallback.
    """
    prov = (provider or os.getenv("LLM_PROVIDER", "template")).lower()
    fallback = build_template_narrative(ring)
    if prov == "template":
        return fallback

    prompt_payload = {
        "banks": ring["banks"],
        "member_count": len(ring["members"]),
        "reasons": [
            {"reason_id": r["reason_id"], "type": r["type"], "evidence": r["evidence"], "text": r["text"]}
            for r in ring.get("reasons", [])
        ],
    }
    sys_msg = (
        "Rewrite the FraudMesh structured attributions into 2 concise sentences. "
        "Return strict JSON: {\"sentences\": [{\"sentence\": str, \"cites\": [reason_id]}]}. "
        "Never add any number, account, or bank not present in the input."
    )

    try:
        raw_json: Optional[dict] = None
        if prov == "gemini" and os.getenv("GEMINI_API_KEY"):
            key = os.environ["GEMINI_API_KEY"]
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}"
            body = json.dumps(
                {
                    "contents": [{"parts": [{"text": f"{sys_msg}\nInput: {json.dumps(prompt_payload)}"}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                }
            ).encode()
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode())
                raw_json = json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
        elif prov == "openai" and os.getenv("OPENAI_API_KEY"):
            req = urllib.request.Request(
                "https://api.openai.com/v1/chat/completions",
                data=json.dumps(
                    {
                        "model": "gpt-4o-mini",
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": sys_msg},
                            {"role": "user", "content": json.dumps(prompt_payload)},
                        ],
                    }
                ).encode(),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}",
                },
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode())
                raw_json = json.loads(data["choices"][0]["message"]["content"])
        elif prov == "anthropic" and os.getenv("ANTHROPIC_API_KEY"):
            req = urllib.request.Request(
                "https://api.anthropic.com/v1/messages",
                data=json.dumps(
                    {
                        "model": "claude-3-5-sonnet-latest",
                        "max_tokens": 300,
                        "system": sys_msg,
                        "messages": [{"role": "user", "content": json.dumps(prompt_payload)}],
                    }
                ).encode(),
                headers={
                    "Content-Type": "application/json",
                    "x-api-key": os.environ["ANTHROPIC_API_KEY"],
                    "anthropic-version": "2023-06-01",
                },
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode())
                raw_json = json.loads(data["content"][0]["text"])

        if raw_json and "sentences" in raw_json:
            candidate = {
                "text": " ".join(s["sentence"] for s in raw_json["sentences"]),
                "sentences": raw_json["sentences"],
                "source": "llm",
                "model_id": prov,
                "validated_at": ring["window"]["end"],
            }
            if validate_narrative(candidate, ring):
                return candidate
    except Exception:
        pass
    return fallback
