import logging
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

_BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if _BACKEND_ROOT not in sys.path:
    sys.path.insert(0, _BACKEND_ROOT)

from app.config import get_settings  # noqa: E402
from app.routes import auth_router, health_router, learning_router, tutor_router  # noqa: E402

settings = get_settings()

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
)
logger = logging.getLogger("learnmate.api")


def create_app() -> FastAPI:
    cfg = get_settings()
    application = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        debug=(cfg.app_env.lower() != "production"),
        description="FastAPI service wrapping LearnMate's AI & Visual Engine with Supabase Auth and PostgreSQL persistence.",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    application.include_router(health_router, prefix="/api")
    application.include_router(auth_router, prefix="/api")
    application.include_router(tutor_router, prefix="/api")
    application.include_router(learning_router, prefix="/api")

    logger.info(
        "LearnMate FastAPI initialized (env=%s, supabase_configured=%s, cors_origins=%s)",
        cfg.app_env,
        bool(cfg.supabase_url and cfg.supabase_anon_key),
        cfg.cors_origins,
    )
    return application


app = create_app()
