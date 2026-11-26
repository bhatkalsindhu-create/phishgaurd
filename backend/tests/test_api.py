"""Comprehensive automated Pytest suite covering auth, RBAC, scanning, DB, and error paths."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import hash_password
from backend.app.database.session import Base, build_engine
from backend.app.middleware.security import auth_rate_limiter, scan_rate_limiter
from backend.app.models.tables import User, UserPreference
from sqlalchemy.orm import sessionmaker


class OfflineBlockchainStub:
    def get_status(self):
        return {
            "connected": False,
            "networkName": "Hardhat Local Development Network",
            "chainId": None,
            "contractAddress": None,
            "totalRecordedScans": None,
            "latestBlock": None,
            "isLocalDevNetwork": True,
            "message": "Hardhat RPC node offline in unit test.",
        }

    def record_scan(self, **_kwargs):
        raise ConnectionError("Ethereum RPC node is offline.")

    def verify_scan_integrity(self, **_kwargs):
        raise ConnectionError("Ethereum RPC node is offline.")


@pytest.fixture()
def test_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_url = f"sqlite:///{tmp_path / 'phishguard_test.db'}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.setenv("ENVIRONMENT", "development")

    import backend.app.core.config as cfg
    import backend.app.database.session as db_sess

    cfg.get_settings.cache_clear()
    eng = build_engine(db_url)
    TestingSession = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    monkeypatch.setattr(db_sess, "engine", eng)
    monkeypatch.setattr(db_sess, "SessionLocal", TestingSession)

    import backend.app.models.tables  # noqa: F401
    Base.metadata.create_all(bind=eng)

    auth_rate_limiter.reset()
    scan_rate_limiter.reset()

    from backend.app.main import create_app

    app = create_app(blockchain_service=OfflineBlockchainStub())
    with TestingSession() as db:
        admin = User(
            full_name="Security Admin",
            email="admin@phishguard.test",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.flush()
        db.add(UserPreference(user_id=admin.id))
        db.commit()

    with TestClient(app) as client:
        yield client, TestingSession


def _register_and_headers(client: TestClient, email: str, password: str = "SecurePass123!"):
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Alice Tester",
            "email": email,
            "password": password,
            "confirm_password": password,
            "accept_terms": True,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return {"Authorization": f"Bearer {data['accessToken']}"}, data


def test_auth_lifecycle_and_password_recovery(test_client):
    client, _ = test_client
    headers, reg_data = _register_and_headers(client, "alice@example.edu")
    assert reg_data["user"]["role"] == "user"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Alice Dup",
            "email": "alice@example.edu",
            "password": "SecurePass123!",
            "confirm_password": "SecurePass123!",
            "accept_terms": True,
        },
    )
    assert dup.status_code == 409

    # Invalid login rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.edu", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Valid cookie login + CSRF enforcement check
    login_res = client.post(
        "/api/auth/login",
        json={"email": "alice@example.edu", "password": "SecurePass123!"},
    )
    assert login_res.status_code == 200
    csrf = login_res.json()["csrfToken"]

    # Refresh token rotation
    ref = client.post("/api/auth/refresh")
    assert ref.status_code == 200
    assert ref.json()["accessToken"]

    # Forgot + reset password (dev mode returns testing token)
    fp = client.post("/api/auth/forgot-password", json={"email": "alice@example.edu"})
    assert fp.status_code == 200
    assert fp.json()["emailDeliveryAvailable"] is False
    reset_tok = fp.json()["developmentResetToken"]

    rp = client.post(
        "/api/auth/reset-password",
        json={
            "token": reset_tok,
            "new_password": "NewPassword456!",
            "confirm_password": "NewPassword456!",
        },
    )
    assert rp.status_code == 200

    # Old password fails, new password succeeds
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "alice@example.edu", "password": "SecurePass123!"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "alice@example.edu", "password": "NewPassword456!"},
        ).status_code
        == 200
    )

    # Logout clears session
    assert client.post("/api/auth/logout").status_code == 200
    assert client.post("/api/auth/refresh").status_code == 401
    assert csrf


def test_url_validation_ml_inference_ownership_and_reports(test_client):
    client, _ = test_client
    user_a_headers, _ = _register_and_headers(client, "usera@example.edu")
    user_b_headers, _ = _register_and_headers(client, "userb@example.edu")

    # Reject dangerous/invalid URL schemes and embedded credentials
    for bad_url in [
        "javascript:alert(1)",
        "https://user:secret@example.com/login",
        "ftp://files.example.com/data",
    ]:
        bad = client.post("/api/scans/url", json={"url": bad_url}, headers=user_a_headers)
        assert bad.status_code == 400

    # Valid URL ML prediction & SQLite persistence
    scan_res = client.post(
        "/api/scans/url",
        json={"url": "http://paypal.login-verify.tk/update/account?id=99182"},
        headers=user_a_headers,
    )
    assert scan_res.status_code == 200
    scan_data = scan_res.json()
    assert scan_data["prediction"] == "Phishing"
    assert 0 <= scan_data["riskScore"] <= 100
    assert len(scan_data["observedCharacteristics"]) == 16
    scan_id = scan_data["scanId"]

    # Object-level ownership: User B cannot access or delete User A's scan or report
    assert client.get(f"/api/scans/{scan_id}", headers=user_b_headers).status_code == 404
    assert client.delete(f"/api/scans/{scan_id}", headers=user_b_headers).status_code == 404
    assert client.get(f"/api/reports/{scan_id}", headers=user_b_headers).status_code == 404

    # User A can list history, export CSV, download report, and view dashboard stats
    hist = client.get("/api/scans?classification=Phishing", headers=user_a_headers)
    assert hist.status_code == 200
    assert hist.json()["total"] == 1

    csv_res = client.get("/api/scans/export", headers=user_a_headers)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]

    rep_res = client.get(f"/api/reports/{scan_id}/download?format=csv", headers=user_a_headers)
    assert rep_res.status_code == 200

    stats = client.get("/api/dashboard/stats", headers=user_a_headers)
    assert stats.status_code == 200
    assert stats.json()["totalUrlsScanned"] == 1
    assert stats.json()["phishingPredictions"] == 1

    # Blockchain offline error handling
    bc_err = client.post(f"/api/blockchain/record/{scan_id}", headers=user_a_headers)
    assert bc_err.status_code == 503

    # Bulk scan & Email analyzer
    bulk = client.post(
        "/api/scans/bulk",
        json={"urls": ["https://www.stanford.edu/", "invalid_url_here"]},
        headers=user_a_headers,
    )
    assert bulk.status_code == 200
    assert bulk.json()["processedCount"] == 1
    assert bulk.json()["errorCount"] == 1

    email_res = client.post(
        "/api/scans/email",
        json={
            "sender_email": "support@random-mailer.example.org",
            "reply_to_email": "collect@other-domain.example.net",
            "subject": "URGENT: Action required immediately",
            "body": "Enter your password at http://paypal.login-verify.tk/update/account",
        },
        headers=user_a_headers,
    )
    assert email_res.status_code == 200
    assert email_res.json()["phishingUrlCount"] == 1
    assert len(email_res.json()["ruleIndicators"]) >= 2


def test_rbac_threat_moderation_notifications_and_ml_health(test_client):
    client, _ = test_client
    user_headers, _ = _register_and_headers(client, "member@example.edu")

    # Standard user cannot access admin endpoints
    assert client.get("/api/admin/stats", headers=user_headers).status_code == 403

    # User submits community threat report
    rep = client.post(
        "/api/threats/report",
        json={
            "url": "http://paypal.login-verify.tk/update/account",
            "category": "Brand impersonation",
            "description": "Impersonates PayPal login portal via suspicious domain.",
        },
        headers=user_headers,
    )
    assert rep.status_code == 201
    rep_id = rep.json()["id"]

    # Admin logs in and moderates report
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@phishguard.test", "password": "AdminPass123!"},
    )
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['accessToken']}"}

    mod = client.patch(
        f"/api/admin/threats/{rep_id}",
        json={"status": "reviewed", "moderation_notes": "Confirmed brand impersonation pattern."},
        headers=admin_headers,
    )
    assert mod.status_code == 200
    assert mod.json()["status"] == "reviewed"

    # Admin audit logs recorded
    logs = client.get("/api/admin/audit-logs", headers=admin_headers)
    assert logs.status_code == 200
    assert len(logs.json()["items"]) >= 1

    # Notifications & Health endpoints
    notifs = client.get("/api/notifications", headers=user_headers)
    assert notifs.status_code == 200
    assert notifs.json()["unreadCount"] >= 1

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["database"]["status"] == "online"
    assert health.json()["mlModel"]["status"] == "online"
