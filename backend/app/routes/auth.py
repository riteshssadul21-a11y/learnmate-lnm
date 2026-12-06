from fastapi import APIRouter, Depends

from ..auth import (
    AuthenticatedUser,
    get_current_user,
    get_my_profile,
    login_student,
    logout_student,
    register_student,
    update_my_profile,
)
from ..schemas.auth import (
    AuthSessionResponse,
    LoginRequest,
    LogoutResponse,
    ProfileUpdateRequest,
    RegisterRequest,
    StudentProfileSchema,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthSessionResponse)
def post_register(payload: RegisterRequest) -> AuthSessionResponse:
    result = register_student(
        email=payload.email,
        password=payload.password,
        full_name=payload.full_name,
        institution=payload.institution,
        branch=payload.branch,
        semester=payload.semester,
        preferred_language=payload.preferred_language,
    )
    return AuthSessionResponse(**result)


@router.post("/login", response_model=AuthSessionResponse)
def post_login(payload: LoginRequest) -> AuthSessionResponse:
    result = login_student(email=payload.email, password=payload.password)
    return AuthSessionResponse(**result)


@router.post("/logout", response_model=LogoutResponse)
def post_logout(current_user: AuthenticatedUser = Depends(get_current_user)) -> LogoutResponse:
    result = logout_student(access_token=current_user.access_token)
    return LogoutResponse(**result)


@router.get("/me", response_model=StudentProfileSchema)
def get_me(current_user: AuthenticatedUser = Depends(get_current_user)) -> StudentProfileSchema:
    profile = get_my_profile(current_user)
    return StudentProfileSchema(**profile)


@router.patch("/me", response_model=StudentProfileSchema)
def patch_me(
    payload: ProfileUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> StudentProfileSchema:
    profile = update_my_profile(current_user, payload.model_dump(exclude_unset=True))
    return StudentProfileSchema(**profile)
