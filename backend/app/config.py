import os
from dataclasses import dataclass

from dotenv import load_dotenv
from fastapi import HTTPException

load_dotenv()


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_version: str
    app_env: str
    log_level: str
    gemini_model: str
    cors_origins: tuple[str, ...]
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    supabase_jwt_secret: str
    supabase_verify_session_with_auth_server: bool

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            app_name="LearnMate (LNM) AI Backend",
            app_version="0.3.0",
            app_env=os.getenv("APP_ENV", "development"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            gemini_model=os.getenv("LEARNMATE_GEMINI_MODEL", "gemini-3.5-flash-lite"),
            cors_origins=tuple(
                origin.strip()
                for origin in os.getenv(
                    "CORS_ORIGINS",
                    "https://learnmate-lnm.vercel.app,http://localhost:5173",
                ).split(",")
                if origin.strip()
            ),
            supabase_url=(os.getenv("SUPABASE_URL") or "").strip().rstrip("/"),
            supabase_anon_key=(os.getenv("SUPABASE_ANON_KEY") or "").strip(),
            supabase_service_role_key=(os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip(),
            supabase_jwt_secret=(os.getenv("SUPABASE_JWT_SECRET") or "").strip(),
            supabase_verify_session_with_auth_server=_parse_bool(
                os.getenv("SUPABASE_VERIFY_SESSION_WITH_AUTH_SERVER"),
                default=False,
            ),
        )


def get_settings() -> Settings:
    return Settings.from_env()


def is_gemini_configured() -> bool:
    """Return whether GEMINI_API_KEY is present without exposing its value."""
    return bool((os.getenv("GEMINI_API_KEY") or "").strip())


def is_supabase_configured() -> bool:
    """Return whether core Supabase URL and anon key are configured."""
    settings = get_settings()
    return bool(settings.supabase_url and settings.supabase_anon_key)


def require_supabase_settings() -> Settings:
    """Return Settings or fail explicitly with HTTP 503 if Supabase is unconfigured."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "SUPABASE_NOT_CONFIGURED",
                "message": (
                    "Supabase database and authentication are not configured. "
                    "Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env."
                ),
            },
        )
    return settings
