"""Administrative CLI for database initialization and first admin provisioning."""

from __future__ import annotations

import argparse
from getpass import getpass

from sqlalchemy import select

from backend.app.core.security import hash_password
from backend.app.database.session import SessionLocal, init_db
from backend.app.models.tables import User, UserPreference


def cmd_init_db() -> None:
    init_db()
    print("Database tables initialized successfully.")


def cmd_create_admin(email: str, full_name: str, password: str | None = None) -> None:
    init_db()
    resolved_pw = password or getpass("Enter administrator password (min 8 chars): ")
    if len(resolved_pw) < 8:
        raise ValueError("Administrator password must be at least 8 characters.")

    clean_email = email.strip().lower()
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == clean_email))
        if existing:
            existing.role = "admin"
            existing.is_active = True
            existing.full_name = full_name.strip()
            existing.password_hash = hash_password(resolved_pw)
            db.commit()
            print(f"Updated existing user '{clean_email}' to active administrator.")
            return

        admin = User(
            full_name=full_name.strip(),
            email=clean_email,
            password_hash=hash_password(resolved_pw),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.flush()
        db.add(UserPreference(user_id=admin.id))
        db.commit()
        print(f"Created administrator account: {clean_email} (id={admin.id})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="PhishGuard Backend CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("init-db", help="Initialize SQLite database tables")

    admin_p = sub.add_parser("create-admin", help="Create or promote an administrator account")
    admin_p.add_argument("--email", required=True)
    admin_p.add_argument("--name", required=True)
    admin_p.add_argument("--password", required=False, default=None)

    args = parser.parse_args()
    if args.command == "init-db":
        cmd_init_db()
    elif args.command == "create-admin":
        cmd_create_admin(args.email, args.name, args.password)
