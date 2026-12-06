import copy
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import jwt

TEST_JWT_SECRET = "learnmate-phase-c-test-jwt-secret-key-min-32-chars!"
TEST_SUPABASE_URL = "https://learnmate-test.supabase.co"
TEST_SUPABASE_ANON_KEY = "test-anon-key-not-a-real-secret"


def mint_test_jwt(
    *,
    user_id: str,
    email: str = "student@example.com",
    secret: str = TEST_JWT_SECRET,
    expires_delta_seconds: int = 3600,
    audience: str = "authenticated",
    issuer: str | None = f"{TEST_SUPABASE_URL}/auth/v1",
) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": audience,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_delta_seconds)).timestamp()),
    }
    if issuer:
        payload["iss"] = issuer
    return jwt.encode(payload, secret, algorithm="HS256")


class InMemoryPostgresWithRLS:
    """In-memory PostgreSQL + RLS simulator matching 001_initial_schema.sql & 002_rls."""

    UNIQUE_KEYS: dict[str, tuple[str, ...]] = {
        "profiles": ("id",),
        "subjects": ("student_id", "subject_key"),
        "learning_sessions": ("student_id", "client_session_key"),
        "conversations": ("session_id",),
        "messages": ("conversation_id", "turn_index"),
        "topic_knowledge_profiles": ("student_id", "topic_key"),
        "mastered_concepts": ("topic_profile_id", "concept_key"),
        "knowledge_gaps": ("topic_profile_id", "concept_key"),
        "learning_progress": ("student_id", "topic_profile_id"),
    }

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.auth_users: dict[str, dict[str, Any]] = {}
        self.revoked_tokens: set[str] = set()
        self.simulate_db_failure: bool = False
        self.tables: dict[str, list[dict[str, Any]]] = {
            "profiles": [],
            "subjects": [],
            "learning_sessions": [],
            "conversations": [],
            "messages": [],
            "topic_knowledge_profiles": [],
            "mastered_concepts": [],
            "knowledge_gaps": [],
            "verification_evidence": [],
            "practice_attempts": [],
            "learning_progress": [],
            "learning_analytics": [],
        }

    def _row_owner_id(self, table: str, row: dict[str, Any]) -> str | None:
        return row.get("id") if table == "profiles" else row.get("student_id")

    def _matches_rls(self, table: str, row: dict[str, Any], auth_uid: str | None) -> bool:
        if not auth_uid:
            return False
        return self._row_owner_id(table, row) == auth_uid

    def _enforce_write_rls(self, table: str, row: dict[str, Any], auth_uid: str | None) -> None:
        if not self._matches_rls(table, row, auth_uid):
            raise RuntimeError(f"new row violates row-level security policy for table \"{table}\"")


class _FakeQueryBuilder:
    def __init__(self, db: InMemoryPostgresWithRLS, table: str, auth_uid: str | None) -> None:
        self._db = db
        self._table = table
        self._auth_uid = auth_uid
        self._op = "select"
        self._filters: list[tuple[str, Any]] = []
        self._order_by: tuple[str, bool] | None = None
        self._limit: int | None = None
        self._payload: Any = None
        self._on_conflict: tuple[str, ...] = ()

    def select(self, _columns: str = "*") -> "_FakeQueryBuilder":
        self._op = "select"
        return self

    def insert(self, payload: dict[str, Any] | list[dict[str, Any]]) -> "_FakeQueryBuilder":
        self._op = "insert"
        self._payload = payload if isinstance(payload, list) else [payload]
        return self

    def upsert(self, payload: dict[str, Any] | list[dict[str, Any]], on_conflict: str = "") -> "_FakeQueryBuilder":
        self._op = "upsert"
        self._payload = payload if isinstance(payload, list) else [payload]
        self._on_conflict = tuple(c.strip() for c in on_conflict.split(",") if c.strip())
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeQueryBuilder":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "_FakeQueryBuilder":
        self._op = "delete"
        return self

    def eq(self, column: str, value: Any) -> "_FakeQueryBuilder":
        self._filters.append((column, value))
        return self

    def order(self, column: str, desc: bool = False) -> "_FakeQueryBuilder":
        self._order_by = (column, desc)
        return self

    def limit(self, count: int) -> "_FakeQueryBuilder":
        self._limit = count
        return self

    def _row_matches_filters(self, row: dict[str, Any]) -> bool:
        return all(row.get(col) == val for col, val in self._filters)

    def execute(self) -> SimpleNamespace:
        if self._db.simulate_db_failure:
            raise RuntimeError("connection to PostgreSQL database lost")

        table_rows = self._db.tables[self._table]
        now = datetime.now(timezone.utc).isoformat()

        if self._op == "select":
            rows = [
                copy.deepcopy(r)
                for r in table_rows
                if self._db._matches_rls(self._table, r, self._auth_uid) and self._row_matches_filters(r)
            ]
            if self._order_by:
                col, desc = self._order_by
                rows.sort(key=lambda r: (r.get(col) is None, r.get(col)), reverse=desc)
            if self._limit is not None:
                rows = rows[: self._limit]
            return SimpleNamespace(data=rows)

        if self._op == "insert":
            inserted: list[dict[str, Any]] = []
            for item in self._payload:
                row = copy.deepcopy(item)
                row.setdefault("id", str(uuid.uuid4()))
                row.setdefault("created_at", now)
                row.setdefault("updated_at", now)
                self._db._enforce_write_rls(self._table, row, self._auth_uid)
                table_rows.append(row)
                inserted.append(copy.deepcopy(row))
            return SimpleNamespace(data=inserted)

        if self._op == "upsert":
            conflict_cols = self._on_conflict or self._db.UNIQUE_KEYS.get(self._table, ("id",))
            results: list[dict[str, Any]] = []
            for item in self._payload:
                row = copy.deepcopy(item)
                self._db._enforce_write_rls(self._table, row, self._auth_uid)
                existing_idx = next(
                    (
                        idx
                        for idx, existing in enumerate(table_rows)
                        if all(existing.get(col) == row.get(col) for col in conflict_cols)
                    ),
                    None,
                )
                if existing_idx is not None:
                    if not self._db._matches_rls(self._table, table_rows[existing_idx], self._auth_uid):
                        raise RuntimeError("RLS violation on upsert")
                    updated = {**table_rows[existing_idx], **row, "updated_at": now}
                    table_rows[existing_idx] = updated
                    results.append(copy.deepcopy(updated))
                else:
                    row.setdefault("id", str(uuid.uuid4()))
                    row.setdefault("created_at", now)
                    row.setdefault("updated_at", now)
                    table_rows.append(row)
                    results.append(copy.deepcopy(row))
            return SimpleNamespace(data=results)

        if self._op == "update":
            updated_rows: list[dict[str, Any]] = []
            for idx, existing in enumerate(table_rows):
                if self._db._matches_rls(self._table, existing, self._auth_uid) and self._row_matches_filters(existing):
                    merged = {**existing, **copy.deepcopy(self._payload), "updated_at": now}
                    table_rows[idx] = merged
                    updated_rows.append(copy.deepcopy(merged))
            return SimpleNamespace(data=updated_rows)

        if self._op == "delete":
            kept: list[dict[str, Any]] = []
            deleted: list[dict[str, Any]] = []
            for existing in table_rows:
                if self._db._matches_rls(self._table, existing, self._auth_uid) and self._row_matches_filters(existing):
                    deleted.append(copy.deepcopy(existing))
                else:
                    kept.append(existing)
            self._db.tables[self._table] = kept
            return SimpleNamespace(data=deleted)

        raise ValueError(f"Unsupported operation {self._op}")


class FakeAuthNamespace:
    def __init__(self, db: InMemoryPostgresWithRLS, require_email_confirm: bool = False) -> None:
        self._db = db
        self._require_email_confirm = require_email_confirm

    def sign_up(self, credentials: dict[str, Any]) -> SimpleNamespace:
        email = str(credentials["email"]).strip().lower()
        password = str(credentials["password"])
        if email in self._db.auth_users:
            raise RuntimeError("User already registered")
        uid = str(uuid.uuid4())
        meta = (credentials.get("options") or {}).get("data") or {}
        self._db.auth_users[email] = {
            "id": uid,
            "email": email,
            "password": password,
            "user_metadata": meta,
        }
        # Simulate DB trigger on auth.users creating profiles row
        self._db.tables["profiles"].append(
            {
                "id": uid,
                "email": email,
                "full_name": meta.get("full_name", ""),
                "institution": meta.get("institution", ""),
                "branch": meta.get("branch", "CSE"),
                "semester": meta.get("semester"),
                "preferred_language": meta.get("preferred_language", "en"),
            }
        )
        user_obj = SimpleNamespace(id=uid, email=email, user_metadata=meta)
        if self._require_email_confirm:
            return SimpleNamespace(user=user_obj, session=None)
        token = mint_test_jwt(user_id=uid, email=email)
        session_obj = SimpleNamespace(access_token=token, refresh_token=f"refresh-{uid}", expires_in=3600)
        return SimpleNamespace(user=user_obj, session=session_obj)

    def sign_in_with_password(self, credentials: dict[str, Any]) -> SimpleNamespace:
        email = str(credentials["email"]).strip().lower()
        password = str(credentials["password"])
        user = self._db.auth_users.get(email)
        if not user or user["password"] != password:
            raise RuntimeError("Invalid login credentials")
        token = mint_test_jwt(user_id=user["id"], email=email)
        user_obj = SimpleNamespace(id=user["id"], email=email, user_metadata=user["user_metadata"])
        session_obj = SimpleNamespace(access_token=token, refresh_token=f"refresh-{user['id']}", expires_in=3600)
        return SimpleNamespace(user=user_obj, session=session_obj)

    def get_user(self, token: str) -> SimpleNamespace:
        if token in self._db.revoked_tokens:
            raise RuntimeError("Session expired or revoked")
        claims = jwt.decode(token, TEST_JWT_SECRET, algorithms=["HS256"], audience="authenticated")
        return SimpleNamespace(user=SimpleNamespace(id=claims["sub"], email=claims.get("email")))


class FakeSupabaseClient:
    """Mimics supabase.Client scoped by optional user JWT for RLS enforcement."""

    def __init__(
        self,
        db: InMemoryPostgresWithRLS,
        access_token: str | None = None,
        require_email_confirm: bool = False,
    ) -> None:
        self._db = db
        self._access_token = access_token
        self._auth_uid: str | None = None
        if access_token:
            self._set_postgrest_auth(access_token)
        self.auth = FakeAuthNamespace(db, require_email_confirm=require_email_confirm)
        self.postgrest = SimpleNamespace(auth=self._set_postgrest_auth)

    def _set_postgrest_auth(self, token: str) -> None:
        self._access_token = token
        # Signature is verified upstream in app.auth.supabase_auth.verify_supabase_jwt
        claims = jwt.decode(token, options={"verify_signature": False})
        self._auth_uid = claims["sub"]

    def table(self, name: str) -> _FakeQueryBuilder:
        return _FakeQueryBuilder(self._db, name, self._auth_uid)
