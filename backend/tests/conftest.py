import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

TEST_VAULT_DIR = Path(__file__).parent / "test_vault_storage"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["VAULT_STORAGE_DIR"] = str(TEST_VAULT_DIR)
os.environ["ARGON2_TIME_COST"] = "1"
os.environ["ARGON2_MEMORY_COST"] = "1024"
os.environ["ARGON2_PARALLELISM"] = "1"

from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import UserRole  # noqa: E402


@pytest.fixture(scope="function")
def db_session():
    TEST_VAULT_DIR.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    for name, desc in [
        ("Owner", "Owner"),
        ("Beneficiary", "Beneficiary"),
        ("Trustee", "Trustee"),
        ("Admin", "Admin"),
    ]:
        db.add(UserRole(name=name, description=desc))
    db.commit()

    try:
        yield db
    finally:
        db.close()
        engine.dispose()
        for f in TEST_VAULT_DIR.glob("*"):
            f.unlink()


@pytest.fixture(scope="function")
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
