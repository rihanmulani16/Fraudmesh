from __future__ import annotations

from pathlib import Path
from sqlalchemy import Column, Integer, String, Text, Boolean, create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker

from api.app.config import settings

Base = declarative_base()


class RingRow(Base):
    __tablename__ = "rings"
    ring_id = Column(String(32), primary_key=True)
    status = Column(String(16), nullable=False, default="new")
    ring_risk = Column(Integer, nullable=False, index=True)
    is_cross_bank = Column(Boolean, nullable=False, default=True)
    banks_json = Column(Text, nullable=False)
    total_value_paise = Column(Integer, nullable=False)
    duration_sec = Column(Integer, nullable=False)
    summary = Column(Text, nullable=False)
    payload_json = Column(Text, nullable=False)


class DecisionRow(Base):
    __tablename__ = "decisions"
    decision_id = Column(String(32), primary_key=True)
    ring_id = Column(String(32), nullable=False, index=True)
    analyst_id = Column(String(64), nullable=False)
    action = Column(String(16), nullable=False)
    reason = Column(Text, nullable=False)
    ts = Column(String(40), nullable=False)
    model_recommendation = Column(String(16), nullable=False)
    agreed_with_model = Column(Boolean, nullable=False)
    supersedes_decision_id = Column(String(32), nullable=True)


class CaseRow(Base):
    __tablename__ = "cases"
    case_id = Column(String(32), primary_key=True)
    outcome = Column(String(32), nullable=False, index=True)
    payload_json = Column(Text, nullable=False)


class MetaRow(Base):
    __tablename__ = "meta"
    key = Column(String(64), primary_key=True)
    value_json = Column(Text, nullable=False)


def make_engine(db_url: str | None = None):
    url = db_url or settings.database_url
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if url.startswith("sqlite:///"):
        db_path = url.replace("sqlite:///", "", 1)
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        eng = create_engine(url, connect_args={"check_same_thread": False})

        @event.listens_for(eng, "connect")
        def _sqlite_pragma(dbapi_conn, _):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.close()

        return eng
    return create_engine(url, pool_pre_ping=True)


engine = make_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db(target_engine=None) -> None:
    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    with eng.begin() as conn:
        if eng.dialect.name == "sqlite":
            conn.execute(
                text(
                    """
                    CREATE TRIGGER IF NOT EXISTS prevent_decisions_update
                    BEFORE UPDATE ON decisions
                    BEGIN
                      SELECT RAISE(ABORT, 'Decisions table is append-only');
                    END;
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE TRIGGER IF NOT EXISTS prevent_decisions_delete
                    BEFORE DELETE ON decisions
                    BEGIN
                      SELECT RAISE(ABORT, 'Decisions table is append-only');
                    END;
                    """
                )
            )
        elif eng.dialect.name == "postgresql":
            conn.execute(
                text(
                    """
                    CREATE OR REPLACE FUNCTION prevent_decision_mutation()
                    RETURNS TRIGGER AS $$
                    BEGIN
                      RAISE EXCEPTION 'Decisions table is append-only';
                    END;
                    $$ LANGUAGE plpgsql;
                    DROP TRIGGER IF EXISTS trg_prevent_decisions_update ON decisions;
                    CREATE TRIGGER trg_prevent_decisions_update
                    BEFORE UPDATE OR DELETE ON decisions
                    FOR EACH ROW EXECUTE FUNCTION prevent_decision_mutation();
                    """
                )
            )


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
