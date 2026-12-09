from __future__ import annotations

import os
from pathlib import Path
from typing import List


class Settings:
    def __init__(self) -> None:
        self.database_url: str = os.getenv("DATABASE_URL", "sqlite:///./data/fraudmesh.db")
        self.cors_origins: List[str] = [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip()
        ]
        self.demo_read_only: bool = os.getenv("DEMO_READ_ONLY", "false").lower() == "true"
        self.evaluator_secret: str = os.getenv("EVALUATOR_SECRET", "")
        root = Path(__file__).resolve().parents[2]
        self.data_dir: Path = Path(os.getenv("DATA_DIR", str(root / "data" / "processed")))
        self.sample_dir: Path = root / "contract" / "sample"
        self.llm_provider: str = os.getenv("LLM_PROVIDER", "template")


settings = Settings()
