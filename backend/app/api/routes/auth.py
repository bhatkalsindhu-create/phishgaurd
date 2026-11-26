"""Authentication, refresh token rotation, and password recovery endpoints."""

from __future__ import annotations

import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.core.config import get_settings
from backend.app.core.security import (
    create_access_token,
    generate_csrf_token,
    generate_opaque_token,
    hash_password,
    sha256_hex,
    verify_password,
)
from backend.app.database.session import get_db
from backend.app.middleware.security import auth_rate_limiter
from backend.app.models.tables import (
    Notification,
    PasswordResetToken,
    RefreshSession,
    User,
    UserPreference,
)
from backend.app.schemas.dto import (
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _set_auth_cookies(response: Response, access_token: str, refresh_token: str, csrf_token: str) -> None:
    settings = get_settings()
    common = {
        "httponly": True,
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "path": "/",
    }
    response.set_cookie(
        "access_token",
        access_token,
        max_age=settings.access_token_expire_minutes * 60,
        **common,
    )
    response.set_cookie(
        "refresh_token",
        refresh_token,
        max_age=settings.refresh_token_expire_days * 86400,
        **common,
    )
    response.set_cookie(
        "csrf_token",
        csrf_token,
        max_age=settings.refresh_token_expire_days * 86400,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    response.delete_cookie("csrf_token", path="/")


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "role": user.role,
        "isActive": user.is_active,
        "createdAt": user.created_at.isoformat(),
    }


def _send_reset_email(to_email: str, reset_token: str) -> bool:
    settings = get_settings()
    if not settings.smtp_configured:
        return False
    msg = EmailMessage()
    msg["Subject"] = "PhishGuard Password Recovery"
    msg["From"] = settings.smtp_from_email
    msg["To"] = to_email
    msg.set_content(
        f"Use the single-use password reset token below (valid for 30 minutes):\n\n{reset_token}\n"
    )
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        if settings.smtp_use_tls:
            smtp.starttls()
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(msg)
    return True


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"register:{client_ip}")

    if not payload.accept_terms:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the Terms of Service and Privacy Policy.",
        )
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="user",
        is_active=True,
    )
    db.add(user)
    db.flush()

    db.add(UserPreference(user_id=user.id))
    db.add(
        Notification(
            user_id=user.id,
            title="Welcome to PhishGuard",
            message="Your account is active. Analyze URLs safely or explore Ethereum threat verification.",
            type="info",
        )
    )

    settings = get_settings()
    access = create_access_token(user.id, user.role)
    refresh_raw = generate_opaque_token()
    csrf = generate_csrf_token()
    db.add(
        RefreshSession(
            user_id=user.id,
            token_hash=sha256_hex(refresh_raw),
            expires_at=datetime.now(timezone.utc)
            + timedelta(days=settings.refresh_token_expire_days),
        )
    )
    db.commit()
    db.refresh(user)

    _set_auth_cookies(response, access, refresh_raw, csrf)
    return {
        "user": _serialize_user(user),
        "accessToken": access,
        "csrfToken": csrf,
    }


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"login:{client_ip}")

    user = db.scalar(select(User).where(User.email == payload.email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been disabled by an administrator.",
        )

    settings = get_settings()
    access = create_access_token(user.id, user.role)
    refresh_raw = generate_opaque_token()
    csrf = generate_csrf_token()

    db.add(
        RefreshSession(
            user_id=user.id,
            token_hash=sha256_hex(refresh_raw),
            expires_at=datetime.now(timezone.utc)
            + timedelta(days=settings.refresh_token_expire_days),
        )
    )
    db.commit()

    _set_auth_cookies(response, access, refresh_raw, csrf)
    return {
        "user": _serialize_user(user),
        "accessToken": access,
        "csrfToken": csrf,
    }


@router.post("/refresh")
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    raw_refresh = request.cookies.get("refresh_token")
    if not raw_refresh:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing.",
        )

    token_hash = sha256_hex(raw_refresh)
    session = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == token_hash))
    now = datetime.now(timezone.utc)
    if not session or session.revoked:
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session expired or revoked.",
        )
    expires_at = (
        session.expires_at.replace(tzinfo=timezone.utc)
        if session.expires_at.tzinfo is None
        else session.expires_at
    )
    if expires_at <= now:
        session.revoked = True
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session expired.",
        )

    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is disabled.",
        )

    # Rotate refresh token on every refresh
    session.revoked = True
    settings = get_settings()
    new_access = create_access_token(user.id, user.role)
    new_refresh = generate_opaque_token()
    csrf = request.cookies.get("csrf_token") or generate_csrf_token()
    db.add(
        RefreshSession(
            user_id=user.id,
            token_hash=sha256_hex(new_refresh),
            expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        )
    )
    db.commit()

    _set_auth_cookies(response, new_access, new_refresh, csrf)
    return {
        "user": _serialize_user(user),
        "accessToken": new_access,
        "csrfToken": csrf,
    }


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    raw_refresh = request.cookies.get("refresh_token")
    if raw_refresh:
        session = db.scalar(
            select(RefreshSession).where(RefreshSession.token_hash == sha256_hex(raw_refresh))
        )
        if session:
            session.revoked = True
            db.commit()
    _clear_auth_cookies(response)
    return {"message": "Logged out successfully."}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), request: Request = None):
    csrf = request.cookies.get("csrf_token") if request else None
    return {
        "user": _serialize_user(current_user),
        "csrfToken": csrf,
    }


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"forgot:{client_ip}")

    settings = get_settings()
    user = db.scalar(select(User).where(User.email == payload.email))
    dev_token = None

    if user and user.is_active:
        raw_token = generate_opaque_token()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=sha256_hex(raw_token),
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()

        if settings.smtp_configured:
            try:
                _send_reset_email(user.email, raw_token)
            except Exception as exc:  # noqa: BLE001
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"SMTP email delivery failed: {exc}",
                ) from exc
        elif not settings.is_production:
            dev_token = raw_token

    if not settings.smtp_configured:
        resp: dict = {
            "emailDeliveryAvailable": False,
            "message": (
                "SMTP email delivery is not configured on this server. "
                + (
                    "Development testing token generated below."
                    if not settings.is_production
                    else "Contact an administrator for recovery."
                )
            ),
        }
        if dev_token and not settings.is_production:
            resp["developmentResetToken"] = dev_token
        return resp

    return {
        "emailDeliveryAvailable": True,
        "message": "If an account matches that email, a password reset link has been sent.",
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    token_hash = sha256_hex(payload.token.strip())
    record = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    now = datetime.now(timezone.utc)
    if not record or record.used:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token is invalid or has already been used.",
        )
    exp = (
        record.expires_at.replace(tzinfo=timezone.utc)
        if record.expires_at.tzinfo is None
        else record.expires_at
    )
    if exp <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has expired.",
        )

    user = db.get(User, record.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    record.used = True
    # Revoke active refresh sessions after password reset
    sessions = db.scalars(
        select(RefreshSession).where(RefreshSession.user_id == user.id, RefreshSession.revoked == False)  # noqa: E712
    ).all()
    for s in sessions:
        s.revoked = True
    db.commit()
    return {"message": "Password reset successfully. Please sign in with your new password."}
