import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.models.models import EncryptedFileMetadata
from tests.test_auth_rbac import register_and_login


def test_production_secret_key_validation():
    # Rejects dev default in production
    with pytest.raises(ValidationError):
        Settings(APP_ENV="production", SECRET_KEY="dev-only-change-in-production-0f9e8d7c6b5a49382716152433425160")

    # Rejects short key in production
    with pytest.raises(ValidationError):
        Settings(APP_ENV="production", SECRET_KEY="too-short-secret")

    # Accepts strong key in production
    s = Settings(APP_ENV="production", SECRET_KEY="a" * 64)
    assert s.APP_ENV == "production"


def test_database_bytea_ciphertext_storage_retrieval_deletion_and_access_control(client, db_session):
    owner_a = register_and_login(client, "Bytea Owner", "bytea_a@example.com", "StrongPass123!", "Owner")
    owner_b = register_and_login(client, "Other Owner", "bytea_b@example.com", "StrongPass123!", "Owner")
    ah = {"Authorization": f"Bearer {owner_a['access_token']}"}
    bh = {"Authorization": f"Bearer {owner_b['access_token']}"}

    # Empty file rejected
    assert client.post(
        "/api/vault/upload",
        files={"file": ("empty.txt", b"", "text/plain")},
        data={"name": "Empty", "category": "Personal Documents"},
        headers=ah,
    ).status_code == 400

    plaintext = b"Confidential BYTEA Encrypted Asset Payload"
    up = client.post(
        "/api/vault/upload",
        files={"file": ("bytea_doc.txt", plaintext, "text/plain")},
        data={"name": "BYTEA Doc", "category": "Legal Documents"},
        headers=ah,
    )
    assert up.status_code == 201, up.text
    asset_id = up.json()["id"]

    # Confirm ciphertext_blob is stored in DB and is NOT plaintext
    meta = db_session.query(EncryptedFileMetadata).filter(EncryptedFileMetadata.asset_id == asset_id).first()
    assert meta is not None
    assert meta.ciphertext_blob is not None
    assert len(meta.ciphertext_blob) > len(plaintext)
    assert plaintext not in meta.ciphertext_blob

    # Owner B cannot download Owner A's BYTEA asset
    assert client.get(f"/api/vault/{asset_id}/download", headers=bh).status_code == 404

    # Owner A downloads and decrypts exact plaintext from DB BYTEA
    dl = client.get(f"/api/vault/{asset_id}/download", headers=ah)
    assert dl.status_code == 200
    assert dl.content == plaintext

    # Deleting asset removes metadata & ciphertext_blob from DB
    assert client.delete(f"/api/vault/{asset_id}", headers=ah).status_code == 200
    assert db_session.query(EncryptedFileMetadata).filter(EncryptedFileMetadata.asset_id == asset_id).first() is None
