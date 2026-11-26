"""Pydantic request and response DTO schemas."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    accept_terms: bool

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., max_length=255)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


class UrlScanRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)
    record_on_blockchain: bool = False
    scan_type: Literal["url", "qr"] = "url"


class BulkScanRequest(BaseModel):
    urls: list[str] = Field(..., min_length=1, max_length=100)
    batch_limit: int = Field(50, ge=1, le=50)
    record_on_blockchain: bool = False


class EmailAnalyzeRequest(BaseModel):
    sender_email: str | None = Field(default=None, max_length=255)
    reply_to_email: str | None = Field(default=None, max_length=255)
    subject: str = Field(..., min_length=1, max_length=500)
    body: str = Field(..., min_length=1, max_length=50000)


class ThreatReportCreateRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)
    category: Literal[
        "Phishing",
        "Credential theft",
        "Suspicious redirects",
        "Brand impersonation",
        "Fake shopping website",
        "Financial scam",
        "Other suspicious activity",
    ]
    description: str = Field(..., min_length=10, max_length=2000)
    scan_id: str | None = None


class ModerationUpdateRequest(BaseModel):
    status: Literal["pending", "reviewed", "rejected"]
    moderation_notes: str = Field("", max_length=1000)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


class PreferencesUpdateRequest(BaseModel):
    theme: Literal["dark", "light"] | None = None
    notify_scan_complete: bool | None = None
    notify_high_risk: bool | None = None
    notify_blockchain: bool | None = None
    notify_reports: bool | None = None
    default_blockchain_record: bool | None = None


class AccountDeleteRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    confirmation_text: str


class QuizSubmitRequest(BaseModel):
    score: int = Field(..., ge=0, le=50)
    total_questions: int = Field(..., ge=1, le=50)


class AdminUserStatusRequest(BaseModel):
    is_active: bool | None = None
    role: Literal["user", "admin"] | None = None


class TamperDemoRequest(BaseModel):
    scan_id: str
    modified_prediction: Literal["Phishing", "Legitimate"]
    modified_risk_score: int = Field(..., ge=0, le=100)


class ApiMessage(BaseModel):
    message: str
    data: dict[str, Any] | None = None
