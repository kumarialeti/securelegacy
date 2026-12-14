import os
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import (
    b64d,
    b64e,
    decrypt_aes_gcm,
    derive_key_argon2id,
    encrypt_aes_gcm,
    generate_random_bytes,
    sha256_hex,
    split_secret_shamir,
)
from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import (
    AccessPolicy,
    DigitalAsset,
    EncryptedFileMetadata,
    EncryptionKeyMetadata,
    Trustee,
    TrusteeKeyShare,
    User,
)
from app.schemas.schemas import AssetOut, AssetUpdateRequest
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/api/vault", tags=["Digital Vault"])
settings = get_settings()

ALLOWED_CATEGORIES = {
    "Personal Documents",
    "Legal Documents",
    "Financial Records",
    "Insurance Documents",
    "Family Records",
    "Property Documents",
    "Other Important Files",
}


def _storage_dir() -> Path:
    path = Path(settings.VAULT_STORAGE_DIR)
    path.mkdir(parents=True, exist_ok=True)
    return path


def read_encrypted_payload(file_meta: EncryptedFileMetadata) -> bytes:
    """Read AES-256-GCM ciphertext from PostgreSQL BYTEA, falling back to local disk for legacy records."""
    if file_meta.ciphertext_blob is not None:
        return bytes(file_meta.ciphertext_blob)
    enc_path = _storage_dir() / file_meta.storage_filename
    if not enc_path.exists():
        raise HTTPException(status_code=404, detail="Encrypted payload missing from storage.")
    return enc_path.read_bytes()


def _owner_kek(owner_id: str, salt: bytes) -> bytes:
    return derive_key_argon2id(f"{settings.SECRET_KEY}::owner_kek::{owner_id}", salt, length=32)


def _trustee_wrap_key(trustee_id: str, salt: bytes) -> bytes:
    return derive_key_argon2id(f"{settings.SECRET_KEY}::trustee_share::{trustee_id}", salt, length=32)


def _asset_to_out(asset: DigitalAsset, db: Session) -> AssetOut:
    policies_count = (
        db.query(AccessPolicy)
        .filter(AccessPolicy.asset_id == asset.id, AccessPolicy.is_active.is_(True))
        .count()
    )
    policy_summary = f"{policies_count} Beneficiar{'y' if policies_count == 1 else 'ies'}" if policies_count else "Private (Unassigned)"
    return AssetOut(
        id=asset.id,
        name=asset.name,
        original_filename=asset.original_filename,
        category=asset.category,
        description=asset.description,
        file_type=asset.file_type,
        file_size_bytes=asset.file_size_bytes,
        encryption_status=asset.encryption_status,
        cipher_algorithm=asset.file_metadata.cipher_algorithm if asset.file_metadata else "AES-256-GCM",
        kdf_algorithm=asset.key_metadata.kdf_algorithm if asset.key_metadata else "Argon2id",
        shamir_threshold_k=asset.key_metadata.shamir_threshold_k if asset.key_metadata else 2,
        shamir_total_n=asset.key_metadata.shamir_total_n if asset.key_metadata else 3,
        access_policy_summary=policy_summary,
        created_at=asset.created_at,
    )


@router.post("/upload", response_model=AssetOut, status_code=status.HTTP_201_CREATED)
async def upload_asset(
    file: UploadFile = File(...),
    name: Optional[str] = Form(default=None),
    category: str = Form(default="Personal Documents"),
    description: str = Form(default=""),
    shamir_threshold_k: int = Form(default=2),
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    if category not in ALLOWED_CATEGORIES:
        category = "Other Important Files"

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 25 MB limit.")

    asset_id = str(uuid.uuid4())
    display_name = (name or file.filename or "Untitled Document").strip()
    orig_filename = os.path.basename(file.filename or "document.bin")
    content_type = file.content_type or "application/octet-stream"

    # 1. Generate fresh 256-bit Data Encryption Key (DEK) and encrypt file with AES-256-GCM
    dek = generate_random_bytes(32)
    file_nonce, ciphertext = encrypt_aes_gcm(dek, raw_bytes, aad=asset_id.encode("utf-8"))
    plaintext_digest = sha256_hex(raw_bytes)

    storage_filename = f"{asset_id}.enc"
    use_db_storage = get_settings().STORAGE_BACKEND.lower() != "local"
    ciphertext_blob = ciphertext if use_db_storage else None
    if not use_db_storage:
        storage_path = _storage_dir() / storage_filename
        storage_path.write_bytes(ciphertext)

    # 2. Derive Owner Key-Encryption Key (KEK) via Argon2id and wrap DEK (never store plaintext DEK)
    kdf_salt = generate_random_bytes(16)
    kek = _owner_kek(current_user.id, kdf_salt)
    wrap_nonce, wrapped_dek = encrypt_aes_gcm(kek, dek, aad=asset_id.encode("utf-8"))

    # 3. Shamir Secret Sharing across active trustees (or default quorum n = max(k, len(trustees)))
    active_trustees: List[Trustee] = (
        db.query(Trustee)
        .filter(Trustee.owner_id == current_user.id, Trustee.invitation_status != "Revoked")
        .order_by(Trustee.created_at.asc())
        .all()
    )
    k = max(1, min(shamir_threshold_k, max(1, len(active_trustees)) if active_trustees else 1))
    n = max(k, len(active_trustees)) if active_trustees else max(k, 1)

    shares = split_secret_shamir(dek, threshold_k=k, total_n=n)

    asset = DigitalAsset(
        id=asset_id,
        owner_id=current_user.id,
        name=display_name,
        original_filename=orig_filename,
        category=category,
        description=description.strip(),
        file_type=content_type,
        file_size_bytes=len(raw_bytes),
        encryption_status="Encrypted",
    )
    db.add(asset)
    db.flush()

    file_meta = EncryptedFileMetadata(
        asset_id=asset.id,
        storage_filename=storage_filename,
        cipher_algorithm="AES-256-GCM",
        nonce_b64=b64e(file_nonce),
        plaintext_sha256=plaintext_digest,
        ciphertext_blob=ciphertext_blob,
    )
    key_meta = EncryptionKeyMetadata(
        asset_id=asset.id,
        kdf_algorithm="Argon2id",
        kdf_salt_b64=b64e(kdf_salt),
        key_wrap_nonce_b64=b64e(wrap_nonce),
        wrapped_dek_b64=b64e(wrapped_dek),
        shamir_threshold_k=k,
        shamir_total_n=n,
    )
    db.add(file_meta)
    db.add(key_meta)
    db.flush()

    # Store wrapped Shamir shares for each active trustee
    for idx, trustee in enumerate(active_trustees):
        if idx >= len(shares):
            break
        share_x, share_bytes = shares[idx]
        trustee.share_index = share_x
        t_key = _trustee_wrap_key(trustee.id, kdf_salt)
        s_nonce, s_cipher = encrypt_aes_gcm(t_key, share_bytes, aad=key_meta.id.encode("utf-8"))
        db.add(
            TrusteeKeyShare(
                key_metadata_id=key_meta.id,
                trustee_id=trustee.id,
                share_index=share_x,
                encrypted_share_b64=b64e(s_cipher),
                share_nonce_b64=b64e(s_nonce),
            )
        )

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="ASSET_UPLOAD_ENCRYPT",
        resource=f"Asset:{asset.name}",
        status="Success",
        details=f"Encrypted with AES-256-GCM; Shamir {k}-of-{n}",
    )
    db.commit()
    db.refresh(asset)
    return _asset_to_out(asset, db)


@router.get("", response_model=List[AssetOut])
def list_assets(
    search: Optional[str] = None,
    category: Optional[str] = None,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    query = db.query(DigitalAsset).filter(DigitalAsset.owner_id == current_user.id)
    if category and category != "All":
        query = query.filter(DigitalAsset.category == category)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(DigitalAsset.name.ilike(term) | DigitalAsset.description.ilike(term))
    assets = query.order_by(DigitalAsset.created_at.desc()).all()
    return [_asset_to_out(a, db) for a in assets]


@router.get("/{asset_id}", response_model=AssetOut)
def get_asset(
    asset_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == asset_id, DigitalAsset.owner_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Digital asset not found.")
    return _asset_to_out(asset, db)


@router.put("/{asset_id}", response_model=AssetOut)
def update_asset(
    asset_id: str,
    payload: AssetUpdateRequest,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == asset_id, DigitalAsset.owner_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Digital asset not found.")
    if payload.name is not None:
        asset.name = payload.name.strip()
    if payload.category is not None and payload.category in ALLOWED_CATEGORIES:
        asset.category = payload.category
    if payload.description is not None:
        asset.description = payload.description.strip()

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="ASSET_UPDATE",
        resource=f"Asset:{asset.name}",
        status="Success",
        details="Updated asset metadata",
    )
    db.commit()
    db.refresh(asset)
    return _asset_to_out(asset, db)


@router.delete("/{asset_id}")
def delete_asset(
    asset_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == asset_id, DigitalAsset.owner_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Digital asset not found.")

    if asset.file_metadata:
        enc_path = _storage_dir() / asset.file_metadata.storage_filename
        if enc_path.exists():
            enc_path.unlink()

    asset_name = asset.name
    db.delete(asset)
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="ASSET_DELETE",
        resource=f"Asset:{asset_name}",
        status="Success",
        details="Deleted encrypted asset and key metadata",
    )
    db.commit()
    return {"message": "Asset deleted."}


@router.get("/{asset_id}/download")
def download_owner_asset(
    asset_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == asset_id, DigitalAsset.owner_id == current_user.id).first()
    if not asset or not asset.file_metadata or not asset.key_metadata:
        raise HTTPException(status_code=404, detail="Encrypted asset not found.")

    ciphertext_bytes = read_encrypted_payload(asset.file_metadata)

    kek = _owner_kek(current_user.id, b64d(asset.key_metadata.kdf_salt_b64))
    dek = decrypt_aes_gcm(
        kek,
        b64d(asset.key_metadata.key_wrap_nonce_b64),
        b64d(asset.key_metadata.wrapped_dek_b64),
        aad=asset.id.encode("utf-8"),
    )
    plaintext = decrypt_aes_gcm(
        dek,
        b64d(asset.file_metadata.nonce_b64),
        ciphertext_bytes,
        aad=asset.id.encode("utf-8"),
    )

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="ASSET_OWNER_DECRYPT_DOWNLOAD",
        resource=f"Asset:{asset.name}",
        status="Success",
        details="Owner decrypted and downloaded asset",
    )
    db.commit()

    return Response(
        content=plaintext,
        media_type=asset.file_type,
        headers={"Content-Disposition": f'attachment; filename="{asset.original_filename}"'},
    )
