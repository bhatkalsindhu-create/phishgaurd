"""SQLAlchemy database engine, session factory, and initialization."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def build_engine(database_url: str | None = None):
    url = database_url or get_settings().database_url
    if url.startswith("sqlite:///"):
        db_file = Path(url.removeprefix("sqlite:///"))
        db_file.parent.mkdir(parents=True, exist_ok=True)
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    eng = create_engine(url, connect_args=connect_args, future=True)

    if url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_conn, _conn_record):
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.close()

    return eng


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db(custom_engine=None) -> None:
    import backend.app.models.tables  # noqa: F401

    target = custom_engine or engine
    insp = inspect(target)
    tables = set(insp.get_table_names())
    # Upgrade cleanly if an incompatible legacy Phase-1 scans table exists without v2 id/user_id columns
    if "scans" in tables:
        scan_cols = {col["name"] for col in insp.get_columns("scans")}
        if "id" not in scan_cols or "user_id" not in scan_cols:
            with target.begin() as conn:
                conn.execute(text("PRAGMA foreign_keys=OFF;"))
                if "blockchain_records" in tables:
                    conn.execute(text("DROP TABLE IF EXISTS blockchain_records;"))
                conn.execute(text("DROP TABLE IF EXISTS scans;"))
                conn.execute(text("PRAGMA foreign_keys=ON;"))

    Base.metadata.create_all(bind=target)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
