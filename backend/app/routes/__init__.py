from .auth import router as auth_router
from .health import router as health_router
from .learning import router as learning_router
from .tutor import router as tutor_router

__all__ = ["auth_router", "health_router", "learning_router", "tutor_router"]
