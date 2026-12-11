import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def _origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


@dataclass(frozen=True)
class Settings:
    # repr=False keeps the key out of logs and error reports.
    # GROQ_API_KEY is the name the old version used, so existing setups keep working.
    api_key: str = field(default_factory=lambda: os.getenv("LLM_API_KEY") or os.getenv("GROQ_API_KEY") or "", repr=False)
    base_url: str = field(default_factory=lambda: os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1"))
    answer_model: str = field(default_factory=lambda: os.getenv("ANSWER_MODEL", "openai/gpt-oss-120b"))
    local_answer_model: str = field(default_factory=lambda: os.getenv("LOCAL_ANSWER_MODEL", "qwen/qwen3.8-27b"))
    vision_model: str = field(default_factory=lambda: os.getenv("VISION_MODEL", "qwen/qwen3.8-27b"))
    intake_model: str = field(default_factory=lambda: os.getenv("INTAKE_MODEL", "openai/gpt-oss-20b"))
    speech_model: str = field(default_factory=lambda: os.getenv("SPEECH_MODEL", "whisper-large-v3"))
    allowed_origins: list[str] = field(default_factory=_origins)
    per_minute: int = field(default_factory=lambda: int(os.getenv("PER_MINUTE_LIMIT", "15")))
    daily: int = field(default_factory=lambda: int(os.getenv("DAILY_LIMIT", "1000")))
    trusted_proxies: int = field(default_factory=lambda: int(os.getenv("TRUSTED_PROXIES", "0")))
