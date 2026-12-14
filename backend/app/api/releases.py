from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Tuple

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.api.vault import read_encrypted_payload
from app.core.config import get_settings
from app.core.crypto import (
    b64d,
    decrypt_aes_gcm,
    derive_key_argon2id,
    reconstruct_secret_lagrange,
    sha256_hex,
)
from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models.models import (
    AccessPolicy,
    Beneficiary,
    DigitalAsset,
    EncryptionKeyMetadata,
    ReleaseRequest,
    TriggerConfiguration,
    Trustee,
    TrusteeApproval,
    TrusteeKeyShare,
    User,
    VerificationRecord,
)
from app.schemas.schemas import ReleaseRequestCreate, TrusteeDecisionRequest, VerificationSubmit
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification
from app.services.release_engine import evaluate_release_conditions

router = APIRouter(prefix="/api/releases", tags=["Controlled Release"])
settings = get_settings()


def _trustee_wrap_key(trustee_id: str, salt: bytes) -> bytes:
    return derive_key_argon2id(f"{settings.SECRET_KEY}::trustee_share::{trustee_id}", salt, length=32)


def _owner_kek(owner_id: str, salt: bytes) -> bytes:
    return derive_key_argon2id(f"{settings.SECRET_KEY}::owner_kek::{owner_id}", salt, length=32)


def _serialize_request(req: ReleaseRequest, db: Session) -> dict:
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == req.asset_id).first()
    ben = db.query(Beneficiary).filter(Beneficiary.id == req.beneficiary_id).first()
    policy = db.query(AccessPolicy).filter(AccessPolicy.id == req.policy_id).first()
    trig = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == req.owner_id).first()
    verifications = (
        db.query(VerificationRecord)
        .filter(VerificationRecord.release_request_id == req.id)
        .order_by(VerificationRecord.created_at.desc())
        .all()
    )
    approvals = (
        db.query(TrusteeApproval)
        .filter(TrusteeApproval.release_request_id == req.id)
        .order_by(TrusteeApproval.decided_at.desc())
        .all()
    )
    eval_res = evaluate_release_conditions(req, policy, trig) if policy else {"can_release": False}
    return {
        "id": req.id,
        "owner_id": req.owner_id,
        "asset_id": req.asset_id,
        "asset_name": asset.name if asset else "Protected Asset",
        "beneficiary_id": req.beneficiary_id,
        "beneficiary_name": ben.full_name if ben else "Beneficiary",
        "beneficiary_email": ben.email if ben else "",
        "policy_id": req.policy_id,
        "status": req.status,
        "trigger_satisfied": req.trigger_satisfied,
        "verification_satisfied": req.verification_satisfied,
        "required_approvals_k": req.required_approvals_k,
        "received_approvals_count": req.received_approvals_count,
        "reason": req.reason,
        "released_at": req.released_at,
        "access_expires_at": req.access_expires_at,
        "created_at": req.created_at,
        "conditions": eval_res,
        "verifications": [
            {
                "id": v.id,
                "method": v.verification_method,
                "evidence_summary": v.evidence_summary,
                "status": v.status,
                "verified_at": v.verified_at,
            }
            for v in verifications
        ],
        "approvals": [
            {
                "id": a.id,
                "trustee_id": a.trustee_id,
                "decision": a.decision,
                "comment": a.comment,
                "share_contributed": a.share_contributed,
                "decided_at": a.decided_at,
            }
            for a in approvals
        ],
    }


@router.get("")
def list_release_requests(
    current_user: User = Depends(require_roles(["Owner", "Beneficiary"])),
    db: Session = Depends(get_db),
):
    role = current_user.role_obj.name if current_user.role_obj else ""
    if role == "Owner":
        reqs = (
            db.query(ReleaseRequest)
            .filter(ReleaseRequest.owner_id == current_user.id)
            .order_by(ReleaseRequest.created_at.desc())
            .all()
        )
    else:
        ben_ids = [
            b.id
            for b in db.query(Beneficiary)
            .filter((Beneficiary.user_id == current_user.id) | (Beneficiary.email == current_user.email))
            .all()
        ]
        if not ben_ids:
            return []
        reqs = (
            db.query(ReleaseRequest)
            .filter(ReleaseRequest.beneficiary_id.in_(ben_ids))
            .order_by(ReleaseRequest.created_at.desc())
            .all()
        )
    return [_serialize_request(r, db) for r in reqs]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_release_request(
    payload: ReleaseRequestCreate,
    current_user: User = Depends(require_roles(["Beneficiary"])),
    db: Session = Depends(get_db),
):
    ben_records = (
        db.query(Beneficiary)
        .filter(
            (Beneficiary.user_id == current_user.id) | (Beneficiary.email == current_user.email),
            Beneficiary.invitation_status != "Revoked",
        )
        .all()
    )
    if not ben_records:
        raise HTTPException(status_code=403, detail="No verified beneficiary designation found.")

    ben_ids = [b.id for b in ben_records]
    policy = (
        db.query(AccessPolicy)
        .filter(
            AccessPolicy.asset_id == payload.asset_id,
            AccessPolicy.beneficiary_id.in_(ben_ids),
            AccessPolicy.is_active.is_(True),
        )
        .first()
    )
    if not policy:
        raise HTTPException(status_code=403, detail="You do not have an active access policy for this asset.")

    key_meta = db.query(EncryptionKeyMetadata).filter(EncryptionKeyMetadata.asset_id == policy.asset_id).first()
    trig = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == policy.owner_id).first()

    trigger_active = bool(trig and trig.status == "Triggered")
    k_required = key_meta.shamir_threshold_k if key_meta else (trig.required_trustee_k if trig else 2)
    initial_status = "Verification Pending" if trigger_active else "Trigger Pending"

    req = ReleaseRequest(
        owner_id=policy.owner_id,
        beneficiary_id=policy.beneficiary_id,
        asset_id=policy.asset_id,
        policy_id=policy.id,
        status=initial_status,
        trigger_satisfied=trigger_active,
        verification_satisfied=False,
        required_approvals_k=k_required,
        received_approvals_count=0,
        reason=payload.reason.strip(),
    )
    db.add(req)
    db.flush()

    create_notification(
        db,
        user_id=policy.owner_id,
        category="Release",
        title="New Asset Release Request",
        message=f"Beneficiary {current_user.full_name} requested release of an assigned asset. Status: {initial_status}.",
    )
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="RELEASE_REQUEST_CREATE",
        resource=f"ReleaseRequest:{req.id}",
        status="Success",
        details=f"Initial status={initial_status}",
    )
    db.commit()
    db.refresh(req)
    return _serialize_request(req, db)


@router.post("/{request_id}/verify")
def verify_release_request(
    request_id: str,
    payload: VerificationSubmit,
    current_user: User = Depends(require_roles(["Owner", "Trustee", "Admin"])),
    db: Session = Depends(get_db),
):
    req = db.query(ReleaseRequest).filter(ReleaseRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Release request not found.")

    role = current_user.role_obj.name if current_user.role_obj else ""
    if role == "Owner" and req.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized.")
    if role == "Trustee":
        is_tr = (
            db.query(Trustee)
            .filter(
                Trustee.owner_id == req.owner_id,
                (Trustee.user_id == current_user.id) | (Trustee.email == current_user.email),
                Trustee.invitation_status != "Revoked",
            )
            .first()
        )
        if not is_tr:
            raise HTTPException(status_code=403, detail="You are not an authorized trustee for this owner.")

    trig = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == req.owner_id).first()
    if not req.trigger_satisfied and not (trig and trig.status == "Triggered"):
        raise HTTPException(
            status_code=400,
            detail="Trigger condition is not active yet. Activate the trigger before verification.",
        )

    req.trigger_satisfied = True
    ver = VerificationRecord(
        release_request_id=req.id,
        verified_by_user_id=current_user.id,
        verification_method=payload.verification_method,
        evidence_summary=payload.evidence_summary.strip(),
        status="Verified" if payload.approved else "Failed",
        verified_at=datetime.now(timezone.utc),
    )
    db.add(ver)

    if payload.approved:
        req.verification_satisfied = True
        req.status = "Trustee Approval Pending"
        # Notify trustees that approval is needed
        trustees = (
            db.query(Trustee)
            .filter(Trustee.owner_id == req.owner_id, Trustee.user_id.isnot(None), Trustee.invitation_status != "Revoked")
            .all()
        )
        for tr in trustees:
            create_notification(
                db,
                user_id=tr.user_id,
                category="Approval",
                title="Trustee Approval Required",
                message=f"Release request {req.id[:8]} passed verification and awaits trustee quorum approval.",
            )
    else:
        req.verification_satisfied = False
        req.status = "Rejected"

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="RELEASE_VERIFICATION",
        resource=f"ReleaseRequest:{req.id}",
        status="Success" if payload.approved else "Failed",
        details=f"Method={payload.verification_method}; Approved={payload.approved}",
    )
    db.commit()
    db.refresh(req)
    return _serialize_request(req, db)


@router.post("/{request_id}/trustee-decision")
def trustee_decision(
    request_id: str,
    payload: TrusteeDecisionRequest,
    current_user: User = Depends(require_roles(["Trustee"])),
    db: Session = Depends(get_db),
):
    req = db.query(ReleaseRequest).filter(ReleaseRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Release request not found.")
    if req.status in ("Released", "Cancelled", "Rejected"):
        raise HTTPException(status_code=400, detail=f"Release request is already {req.status}.")

    trustee = (
        db.query(Trustee)
        .filter(
            Trustee.owner_id == req.owner_id,
            (Trustee.user_id == current_user.id) | (Trustee.email == current_user.email),
            Trustee.invitation_status != "Revoked",
        )
        .first()
    )
    if not trustee:
        raise HTTPException(status_code=403, detail="You are not an authorized trustee for this asset owner.")

    existing = (
        db.query(TrusteeApproval)
        .filter(TrusteeApproval.release_request_id == req.id, TrusteeApproval.trustee_id == trustee.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="You have already submitted a decision for this request.")

    share_contributed = False
    if payload.decision == "Approved":
        if not req.verification_satisfied:
            raise HTTPException(status_code=400, detail="Verification must be completed before trustee approval.")
        # Mark trustee's Shamir key share as contributed for this release request
        key_meta = db.query(EncryptionKeyMetadata).filter(EncryptionKeyMetadata.asset_id == req.asset_id).first()
        if key_meta:
            t_share = (
                db.query(TrusteeKeyShare)
                .filter(TrusteeKeyShare.key_metadata_id == key_meta.id, TrusteeKeyShare.trustee_id == trustee.id)
                .first()
            )
            if t_share:
                t_share.contributed_for_release_id = req.id
                share_contributed = True

    approval = TrusteeApproval(
        release_request_id=req.id,
        trustee_id=trustee.id,
        decision=payload.decision,
        comment=payload.comment.strip(),
        share_contributed=share_contributed,
    )
    db.add(approval)
    db.flush()

    if payload.decision == "Rejected":
        req.status = "Rejected"
    else:
        approved_count = (
            db.query(TrusteeApproval)
            .filter(TrusteeApproval.release_request_id == req.id, TrusteeApproval.decision == "Approved")
            .count()
        )
        req.received_approvals_count = approved_count
        if approved_count >= req.required_approvals_k:
            req.status = "Approved"

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action=f"TRUSTEE_{payload.decision.upper()}",
        resource=f"ReleaseRequest:{req.id}",
        status="Success",
        details=f"Approvals={req.received_approvals_count}/{req.required_approvals_k}",
    )
    db.commit()
    db.refresh(req)
    return _serialize_request(req, db)


@router.post("/{request_id}/reconstruct-and-release")
def reconstruct_and_release(
    request_id: str,
    current_user: User = Depends(require_roles(["Owner", "Trustee", "Beneficiary"])),
    db: Session = Depends(get_db),
):
    req = db.query(ReleaseRequest).filter(ReleaseRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Release request not found.")

    policy = db.query(AccessPolicy).filter(AccessPolicy.id == req.policy_id).first()
    trig = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == req.owner_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Access policy not found.")

    eval_res = evaluate_release_conditions(req, policy, trig)
    if not eval_res["can_release"]:
        raise HTTPException(
            status_code=400,
            detail=f"Release conditions not met: {eval_res}",
        )

    asset = db.query(DigitalAsset).filter(DigitalAsset.id == req.asset_id).first()
    key_meta = db.query(EncryptionKeyMetadata).filter(EncryptionKeyMetadata.asset_id == req.asset_id).first()
    if not asset or not key_meta or not asset.file_metadata:
        raise HTTPException(status_code=404, detail="Encrypted asset metadata missing.")

    # Reconstruct DEK via Lagrange interpolation from contributed trustee Shamir shares
    contributed_shares = (
        db.query(TrusteeKeyShare)
        .filter(
            TrusteeKeyShare.key_metadata_id == key_meta.id,
            TrusteeKeyShare.contributed_for_release_id == req.id,
        )
        .all()
    )

    reconstructed_dek = None
    if len(contributed_shares) >= key_meta.shamir_threshold_k:
        decoded_shares: List[Tuple[int, bytes]] = []
        salt = b64d(key_meta.kdf_salt_b64)
        for ts in contributed_shares[: key_meta.shamir_threshold_k]:
            t_key = _trustee_wrap_key(ts.trustee_id, salt)
            share_bytes = decrypt_aes_gcm(
                t_key,
                b64d(ts.share_nonce_b64),
                b64d(ts.encrypted_share_b64),
                aad=key_meta.id.encode("utf-8"),
            )
            decoded_shares.append((ts.share_index, share_bytes))
        reconstructed_dek = reconstruct_secret_lagrange(decoded_shares)
    else:
        # Fallback check if threshold_k == 1 and no trustees were assigned at upload time
        if key_meta.shamir_threshold_k == 1 and db.query(TrusteeKeyShare).filter(TrusteeKeyShare.key_metadata_id == key_meta.id).count() == 0:
            kek = _owner_kek(req.owner_id, b64d(key_meta.kdf_salt_b64))
            reconstructed_dek = decrypt_aes_gcm(
                kek,
                b64d(key_meta.key_wrap_nonce_b64),
                b64d(key_meta.wrapped_dek_b64),
                aad=asset.id.encode("utf-8"),
            )
        else:
            raise HTTPException(
                status_code=400,
                detail="Insufficient contributed trustee Shamir shares to reconstruct the encryption key.",
            )

    # Verify reconstructed DEK successfully decrypts and matches original SHA-256
    ciphertext_bytes = read_encrypted_payload(asset.file_metadata)
    plaintext = decrypt_aes_gcm(
        reconstructed_dek,
        b64d(asset.file_metadata.nonce_b64),
        ciphertext_bytes,
        aad=asset.id.encode("utf-8"),
    )
    if sha256_hex(plaintext) != asset.file_metadata.plaintext_sha256:
        raise HTTPException(status_code=500, detail="Integrity verification failed after key reconstruction.")

    now = datetime.now(timezone.utc)
    req.status = "Released"
    req.released_at = now
    req.access_expires_at = now + timedelta(days=policy.access_duration_days)

    ben = db.query(Beneficiary).filter(Beneficiary.id == req.beneficiary_id).first()
    if ben and ben.user_id:
        create_notification(
            db,
            user_id=ben.user_id,
            category="Release",
            title="Authorized Asset Released",
            message=f"Asset '{asset.name}' has been released for your account until {req.access_expires_at.strftime('%Y-%m-%d')}.",
        )

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="KEY_RECONSTRUCT_AND_RELEASE",
        resource=f"Asset:{asset.name}",
        status="Success",
        details=f"Lagrange key reconstruction succeeded; released to {ben.email if ben else 'beneficiary'}",
    )
    db.commit()
    db.refresh(req)
    return _serialize_request(req, db)


@router.get("/{request_id}/download")
def download_released_asset(
    request_id: str,
    current_user: User = Depends(require_roles(["Beneficiary"])),
    db: Session = Depends(get_db),
):
    req = db.query(ReleaseRequest).filter(ReleaseRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Release request not found.")
    if req.status != "Released":
        raise HTTPException(status_code=403, detail="Asset has not been released.")

    ben = db.query(Beneficiary).filter(Beneficiary.id == req.beneficiary_id).first()
    if not ben or (ben.user_id != current_user.id and ben.email != current_user.email) or ben.invitation_status == "Revoked":
        raise HTTPException(status_code=403, detail="Unauthorized beneficiary access.")

    now = datetime.now(timezone.utc)
    expires_at = req.access_expires_at
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at and now > expires_at:
        raise HTTPException(status_code=403, detail="Time-limited access window has expired.")

    policy = db.query(AccessPolicy).filter(AccessPolicy.id == req.policy_id).first()
    if not policy or not policy.is_active:
        raise HTTPException(status_code=403, detail="Access policy is inactive.")

    asset = db.query(DigitalAsset).filter(DigitalAsset.id == req.asset_id).first()
    key_meta = db.query(EncryptionKeyMetadata).filter(EncryptionKeyMetadata.asset_id == req.asset_id).first()
    if not asset or not key_meta or not asset.file_metadata:
        raise HTTPException(status_code=404, detail="Asset not found.")

    kek = _owner_kek(req.owner_id, b64d(key_meta.kdf_salt_b64))
    dek = decrypt_aes_gcm(
        kek,
        b64d(key_meta.key_wrap_nonce_b64),
        b64d(key_meta.wrapped_dek_b64),
        aad=asset.id.encode("utf-8"),
    )
    ciphertext_bytes = read_encrypted_payload(asset.file_metadata)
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
        action="BENEFICIARY_ASSET_ACCESS",
        resource=f"Asset:{asset.name}",
        status="Success",
        details=f"Scope={policy.permission_scope}",
    )
    db.commit()

    disposition = "inline" if policy.permission_scope == "read_only" else f'attachment; filename="{asset.original_filename}"'
    return Response(
        content=plaintext,
        media_type=asset.file_type,
        headers={"Content-Disposition": disposition},
    )
