from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(default="", max_length=120)
    institution: str = Field(default="", max_length=160)
    branch: str = Field(default="CSE", max_length=80)
    semester: int | None = Field(default=None, ge=1, le=8)
    preferred_language: Literal["en", "hi", "mr"] = "en"

    @field_validator("email")
    @classmethod
    def validate_email_shape(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("A valid email address is required.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    institution: str | None = Field(default=None, max_length=160)
    branch: str | None = Field(default=None, max_length=80)
    semester: int | None = Field(default=None, ge=1, le=8)
    preferred_language: Literal["en", "hi", "mr"] | None = None


class StudentProfileSchema(BaseModel):
    id: str
    email: str | None = None
    full_name: str = ""
    institution: str = ""
    branch: str = "CSE"
    semester: int | None = None
    preferred_language: str = "en"
    created_at: Any = None
    updated_at: Any = None


class AuthSessionResponse(BaseModel):
    status: str
    confirmation_required: bool = False
    user: StudentProfileSchema
    access_token: str | None = None
    refresh_token: str | None = None
    expires_in: int | None = None
    token_type: str = "bearer"


class LogoutResponse(BaseModel):
    status: str
    message: str
