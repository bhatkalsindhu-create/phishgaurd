"""Authentication, CSRF, and role-based access control dependencies."""

from __future__ import annotations

import hmac
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.core.security import decode_access_token
from backend.app.database.session import get_db
from backend.app.models.tables import User


def _extract_token(request: Request) -> tuple[str | None, bool]:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header.removeprefix("Bearer ").strip(), False
    cookie_token = request.cookies.get("access_token")
    if cookie_token:
        return cookie_token, True
    return None, False


def _enforce_csrf(request: Request) -> None:
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    csrf_cookie = request.cookies.get("csrf_token")
    csrf_header = request.headers.get("X-CSRF-Token")
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing or invalid CSRF token.",
        )


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    token, via_cookie = _extract_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    if via_cookie:
        _enforce_csrf(request)

    try:
        payload = decode_access_token(token)
        user_id = str(payload.get("sub", ""))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
        ) from exc

    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is unavailable or disabled.",
        )
    return user


def get_current_user_optional(
    request: Request,
    db: Session = Depends(get_db),
) -> User | None:
    token, _ = _extract_token(request)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user = db.get(User, str(payload.get("sub", "")))
        return user if user and user.is_active else None
    except Exception:  # noqa: BLE001
        return None


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return current_user
