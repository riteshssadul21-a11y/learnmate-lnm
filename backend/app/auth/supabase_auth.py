import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from supabase import Client, ClientOptions, create_client

from ..config import Settings, require_supabase_settings

logger = logging.getLogger("learnmate.auth")

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    email: str | None
    role: str
    access_token: str
    claims: dict[str, Any]


def create_supabase_anon_client(settings: Settings | None = None) -> Client:
    """Create a Supabase client using only the public anon key (subject to RLS)."""
    cfg = settings or require_supabase_settings()
    return create_client(cfg.supabase_url, cfg.supabase_anon_key)


def create_supabase_user_client(access_token: str, settings: Settings | None = None) -> Client:
    """Create a Supabase client scoped to the authenticated student's JWT for Postgres RLS."""
    cfg = settings or require_supabase_settings()
    options = ClientOptions(
        headers={
            "Authorization": f"Bearer {access_token}",
        }
    )
    client = create_client(cfg.supabase_url, cfg.supabase_anon_key, options=options)
    client.postgrest.auth(access_token)
    return client


@lru_cache(maxsize=8)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=300)


def _decode_jwt_claims(token: str, settings: Settings) -> dict[str, Any]:
    """Verify Supabase JWT cryptographic signature and standard claims."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Malformed authentication token."},
        ) from exc

    alg = str(header.get("alg") or "").upper()
    expected_issuer = f"{settings.supabase_url}/auth/v1" if settings.supabase_url else None

    try:
        if alg.startswith("HS"):
            if not settings.supabase_jwt_secret:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail={
                        "code": "SUPABASE_JWT_SECRET_MISSING",
                        "message": "SUPABASE_JWT_SECRET is required to verify HS256 tokens.",
                    },
                )
            claims = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=[alg],
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )
        elif alg in {"RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "EDDSA"}:
            if not settings.supabase_url:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail={
                        "code": "SUPABASE_NOT_CONFIGURED",
                        "message": "SUPABASE_URL is required to verify asymmetric JWTs.",
                    },
                )
            jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
            signing_key = _get_jwk_client(jwks_url).get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
                issuer=expected_issuer,
                options={"require": ["exp", "sub"]},
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "UNSUPPORTED_TOKEN_ALG", "message": "Unsupported JWT algorithm."},
            )
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED", "message": "Authentication token has expired."},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Invalid authentication token."},
        ) from exc
    except Exception as exc:
        logger.warning("Unexpected JWT verification failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Authentication verification failed."},
        ) from exc

    user_id = str(claims.get("sub") or "").strip()
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN", "message": "Token missing subject identity."},
        )

    if expected_issuer and claims.get("iss") and str(claims.get("iss")).rstrip("/") != expected_issuer:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_TOKEN_ISSUER", "message": "Token issuer mismatch."},
        )

    return claims


def verify_supabase_jwt(
    token: str,
    *,
    settings: Settings | None = None,
    auth_client_factory=None,
) -> AuthenticatedUser:
    """Validate a Supabase access token locally and optionally confirm session status."""
    cfg = settings or require_supabase_settings()
    claims = _decode_jwt_claims(token, cfg)

    if cfg.supabase_verify_session_with_auth_server:
        try:
            factory = auth_client_factory or create_supabase_anon_client
            client = factory(cfg)
            user_resp = client.auth.get_user(token)
            if not user_resp or not getattr(user_resp, "user", None):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "SESSION_REVOKED", "message": "Session is no longer active."},
                )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "SESSION_INVALID", "message": "Session validation failed."},
            ) from exc

    return AuthenticatedUser(
        user_id=str(claims["sub"]),
        email=claims.get("email"),
        role=str(claims.get("role") or "authenticated"),
        access_token=token,
        claims=claims,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency enforcing authenticated Bearer JWT on protected routes."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "AUTHENTICATION_REQUIRED",
                "message": "Authorization Bearer token is required.",
            },
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_supabase_jwt(credentials.credentials.strip())


def _safe_auth_error(exc: Exception, fallback_message: str, default_status: int = 400) -> HTTPException:
    msg = str(exc) or fallback_message
    lower = msg.lower()
    if "already registered" in lower or "already exists" in lower:
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "USER_ALREADY_EXISTS", "message": "An account with this email already exists."},
        )
    if "invalid login credentials" in lower or "invalid credentials" in lower or "email not confirmed" in lower:
        return HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": msg},
        )
    return HTTPException(
        status_code=default_status,
        detail={"code": "AUTH_ERROR", "message": msg},
    )


def register_student(
    *,
    email: str,
    password: str,
    full_name: str = "",
    institution: str = "",
    branch: str = "CSE",
    semester: int | None = None,
    preferred_language: str = "en",
    client_factory=None,
    user_client_factory=None,
) -> dict[str, Any]:
    """Register a student via Supabase Auth and initialize profile when session is issued."""
    cfg = require_supabase_settings()
    anon_factory = client_factory or create_supabase_anon_client
    scoped_factory = user_client_factory or create_supabase_user_client
    client = anon_factory(cfg)

    try:
        auth_response = client.auth.sign_up(
            {
                "email": email,
                "password": password,
                "options": {
                    "data": {
                        "full_name": full_name,
                        "institution": institution,
                        "branch": branch,
                        "semester": semester,
                        "preferred_language": preferred_language,
                    }
                },
            }
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise _safe_auth_error(exc, "Student registration failed.") from exc

    user = getattr(auth_response, "user", None)
    session = getattr(auth_response, "session", None)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "AUTH_EMPTY_RESPONSE", "message": "Supabase did not return user metadata."},
        )

    profile_payload: dict[str, Any] = {
        "id": str(user.id),
        "email": getattr(user, "email", None) or email,
        "full_name": full_name,
        "institution": institution,
        "branch": branch or "CSE",
        "semester": semester,
        "preferred_language": preferred_language,
    }

    if session and getattr(session, "access_token", None):
        user_client = scoped_factory(session.access_token, cfg)
        try:
            user_client.table("profiles").upsert(profile_payload, on_conflict="id").execute()
        except Exception as exc:
            logger.warning("Profile upsert after signup returned error: %s", type(exc).__name__)

        return {
            "status": "registered",
            "confirmation_required": False,
            "user": profile_payload,
            "access_token": session.access_token,
            "refresh_token": getattr(session, "refresh_token", None),
            "expires_in": getattr(session, "expires_in", None),
            "token_type": "bearer",
        }

    return {
        "status": "confirmation_required",
        "confirmation_required": True,
        "user": profile_payload,
        "access_token": None,
        "refresh_token": None,
        "expires_in": None,
        "token_type": "bearer",
    }


def login_student(
    *,
    email: str,
    password: str,
    client_factory=None,
    user_client_factory=None,
) -> dict[str, Any]:
    """Authenticate an existing student with email & password via Supabase Auth."""
    cfg = require_supabase_settings()
    anon_factory = client_factory or create_supabase_anon_client
    scoped_factory = user_client_factory or create_supabase_user_client
    client = anon_factory(cfg)

    try:
        auth_response = client.auth.sign_in_with_password({"email": email, "password": password})
    except HTTPException:
        raise
    except Exception as exc:
        raise _safe_auth_error(exc, "Invalid email or password.", default_status=401) from exc

    user = getattr(auth_response, "user", None)
    session = getattr(auth_response, "session", None)
    if not user or not session or not getattr(session, "access_token", None):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."},
        )

    user_client = scoped_factory(session.access_token, cfg)
    profile = _ensure_and_fetch_profile(
        user_client=user_client,
        user_id=str(user.id),
        email=getattr(user, "email", None) or email,
        user_metadata=getattr(user, "user_metadata", None) or {},
    )

    return {
        "status": "authenticated",
        "confirmation_required": False,
        "user": profile,
        "access_token": session.access_token,
        "refresh_token": getattr(session, "refresh_token", None),
        "expires_in": getattr(session, "expires_in", None),
        "token_type": "bearer",
    }


def logout_student(
    *,
    access_token: str,
    http_post=None,
) -> dict[str, Any]:
    """Revoke the current student's Supabase session via GoTrue logout endpoint."""
    cfg = require_supabase_settings()
    logout_url = f"{cfg.supabase_url}/auth/v1/logout"
    post_fn = http_post or httpx.post
    try:
        resp = post_fn(
            logout_url,
            headers={
                "Authorization": f"Bearer {access_token}",
                "apikey": cfg.supabase_anon_key,
            },
            timeout=10.0,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "AUTH_SERVICE_UNAVAILABLE", "message": "Could not reach Supabase Auth for logout."},
        ) from exc

    if resp.status_code not in {200, 204}:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "LOGOUT_FAILED", "message": "Supabase session logout was rejected."},
        )

    return {"status": "logged_out", "message": "Session revoked successfully."}


def _ensure_and_fetch_profile(
    *,
    user_client: Client,
    user_id: str,
    email: str | None,
    user_metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Fetch authenticated student's profile under RLS, creating it if missing."""
    try:
        res = (
            user_client.table("profiles")
            .select("id, email, full_name, institution, branch, semester, preferred_language, created_at, updated_at")
            .eq("id", user_id)
            .execute()
        )
        rows = res.data or []
        if rows:
            return rows[0]

        meta = user_metadata or {}
        seed = {
            "id": user_id,
            "email": email,
            "full_name": str(meta.get("full_name") or ""),
            "institution": str(meta.get("institution") or ""),
            "branch": str(meta.get("branch") or "CSE"),
            "semester": meta.get("semester"),
            "preferred_language": meta.get("preferred_language") if meta.get("preferred_language") in {"en", "hi", "mr"} else "en",
        }
        inserted = user_client.table("profiles").upsert(seed, on_conflict="id").execute()
        if inserted.data:
            return inserted.data[0]
        return seed
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed loading/initializing profile for %s: %s", user_id, type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_ERROR", "message": "Unable to load student profile from database."},
        ) from exc


def get_my_profile(
    current_user: AuthenticatedUser,
    *,
    user_client_factory=None,
) -> dict[str, Any]:
    """Return the authenticated student's profile row enforced by RLS."""
    cfg = require_supabase_settings()
    scoped_factory = user_client_factory or create_supabase_user_client
    user_client = scoped_factory(current_user.access_token, cfg)
    return _ensure_and_fetch_profile(
        user_client=user_client,
        user_id=current_user.user_id,
        email=current_user.email,
        user_metadata=current_user.claims.get("user_metadata") if isinstance(current_user.claims, dict) else None,
    )


def update_my_profile(
    current_user: AuthenticatedUser,
    updates: dict[str, Any],
    *,
    user_client_factory=None,
) -> dict[str, Any]:
    """Update the authenticated student's own profile row under RLS."""
    cfg = require_supabase_settings()
    scoped_factory = user_client_factory or create_supabase_user_client
    user_client = scoped_factory(current_user.access_token, cfg)
    clean_updates = {k: v for k, v in updates.items() if v is not None}
    clean_updates["id"] = current_user.user_id
    if current_user.email and "email" not in clean_updates:
        clean_updates["email"] = current_user.email

    try:
        res = user_client.table("profiles").upsert(clean_updates, on_conflict="id").execute()
        if res.data:
            return res.data[0]
        return _ensure_and_fetch_profile(
            user_client=user_client,
            user_id=current_user.user_id,
            email=current_user.email,
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed updating profile for %s: %s", current_user.user_id, type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_ERROR", "message": "Unable to update student profile."},
        ) from exc
