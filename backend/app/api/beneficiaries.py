from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.invitations import _sync_expiry, create_and_send_invitation
from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import (
    AccessPolicy,
    Beneficiary,
    DigitalAsset,
    Invitation,
    ReleaseRequest,
    User,
)
from app.schemas.schemas import BeneficiaryCreate, BeneficiaryOut
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/api/beneficiaries", tags=["Beneficiaries"])


def _to_beneficiary_out(ben: Beneficiary, db: Session) -> BeneficiaryOut:
    inv = (
        db.query(Invitation)
        .filter(Invitation.beneficiary_id == ben.id)
        .order_by(Invitation.created_at.desc())
        .first()
    )
    if inv:
        _sync_expiry(inv, db)
    return BeneficiaryOut(
        id=ben.id,
        owner_id=ben.owner_id,
        user_id=ben.user_id,
        full_name=ben.full_name,
        email=ben.email,
        relationship_label=ben.relationship_label,
        invitation_status=inv.status if inv else ben.invitation_status,
        is_verified=ben.is_verified,
        created_at=ben.created_at,
        invitation_id=inv.id if inv else None,
        email_delivery_status=inv.email_delivery_status if inv else None,
        email_error=inv.email_error if inv else None,
        expires_at=inv.expires_at if inv else None,
    )


@router.get("", response_model=List[BeneficiaryOut])
def list_beneficiaries(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Beneficiary)
        .filter(Beneficiary.owner_id == current_user.id)
        .order_by(Beneficiary.created_at.desc())
        .all()
    )
    out = [_to_beneficiary_out(r, db) for r in rows]
    db.commit()
    return out


@router.post("", response_model=BeneficiaryOut, status_code=status.HTTP_201_CREATED)
def create_beneficiary(
    payload: BeneficiaryCreate,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    existing = (
        db.query(Beneficiary)
        .filter(Beneficiary.owner_id == current_user.id, Beneficiary.email == email)
        .first()
    )
    if existing and existing.invitation_status != "Revoked":
        raise HTTPException(
            status_code=400,
            detail="An active or pending beneficiary invitation already exists for this email.",
        )

    if existing and existing.invitation_status == "Revoked":
        ben = existing
        ben.full_name = payload.full_name.strip()
        ben.relationship_label = payload.relationship_label.strip()
        ben.user_id = None
        ben.is_verified = False
    else:
        ben = Beneficiary(
            owner_id=current_user.id,
            user_id=None,
            full_name=payload.full_name.strip(),
            email=email,
            relationship_label=payload.relationship_label.strip(),
            invitation_status="Pending",
            is_verified=False,
        )
        db.add(ben)
    db.flush()

    # Optionally assign specific assets (never all assets automatically)
    for asset_id in payload.assigned_asset_ids:
        asset = db.query(DigitalAsset).filter(
            DigitalAsset.id == asset_id, DigitalAsset.owner_id == current_user.id
        ).first()
        if asset:
            exists_pol = (
                db.query(AccessPolicy)
                .filter(AccessPolicy.asset_id == asset.id, AccessPolicy.beneficiary_id == ben.id)
                .first()
            )
            if not exists_pol:
                db.add(
                    AccessPolicy(
                        owner_id=current_user.id,
                        asset_id=asset.id,
                        beneficiary_id=ben.id,
                        permission_scope=payload.permission_scope,
                        access_duration_days=30,
                        is_active=True,
                    )
                )

    inv = create_and_send_invitation(
        db,
        owner=current_user,
        role="Beneficiary",
        invited_name=ben.full_name,
        invited_email=email,
        personal_message=payload.personal_message,
        beneficiary_id=ben.id,
    )
    ben.invitation_status = inv.status

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="BENEFICIARY_INVITE",
        resource=f"Beneficiary:{email}",
        status="Success" if inv.email_delivery_status == "Sent" else "Failed",
        details=f"Invitation status={inv.status}",
    )
    db.commit()
    db.refresh(ben)
    return _to_beneficiary_out(ben, db)


@router.post("/{beneficiary_id}/revoke", response_model=BeneficiaryOut)
def revoke_beneficiary(
    beneficiary_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    ben = (
        db.query(Beneficiary)
        .filter(Beneficiary.id == beneficiary_id, Beneficiary.owner_id == current_user.id)
        .first()
    )
    if not ben:
        raise HTTPException(status_code=404, detail="Beneficiary not found.")

    ben.invitation_status = "Revoked"
    ben.is_verified = False

    invs = db.query(Invitation).filter(Invitation.beneficiary_id == ben.id).all()
    for inv in invs:
        inv.status = "Revoked"

    policies = db.query(AccessPolicy).filter(AccessPolicy.beneficiary_id == ben.id).all()
    for p in policies:
        p.is_active = False

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="BENEFICIARY_REVOKE",
        resource=f"Beneficiary:{ben.email}",
        status="Success",
        details="Beneficiary invitation and access revoked",
    )
    db.commit()
    db.refresh(ben)
    return _to_beneficiary_out(ben, db)


# --- Beneficiary Portal Endpoints ---
@router.get("/portal/assigned")
def beneficiary_assigned_documents(
    current_user: User = Depends(require_roles(["Beneficiary"])),
    db: Session = Depends(get_db),
):
    ben_records = (
        db.query(Beneficiary)
        .filter(
            Beneficiary.user_id == current_user.id,
            Beneficiary.is_verified.is_(True),
            Beneficiary.invitation_status != "Revoked",
        )
        .all()
    )
    if not ben_records:
        return []

    ben_ids = [b.id for b in ben_records]
    policies = (
        db.query(AccessPolicy)
        .filter(AccessPolicy.beneficiary_id.in_(ben_ids), AccessPolicy.is_active.is_(True))
        .all()
    )
    results = []
    for p in policies:
        asset = db.query(DigitalAsset).filter(DigitalAsset.id == p.asset_id).first()
        owner = db.query(User).filter(User.id == p.owner_id).first()
        req = (
            db.query(ReleaseRequest)
            .filter(ReleaseRequest.policy_id == p.id)
            .order_by(ReleaseRequest.created_at.desc())
            .first()
        )
        if asset:
            results.append(
                {
                    "policy_id": p.id,
                    "beneficiary_id": p.beneficiary_id,
                    "asset_id": asset.id,
                    "asset_name": asset.name,
                    "category": asset.category,
                    "owner_name": owner.full_name if owner else "Owner",
                    "permission_scope": p.permission_scope,
                    "release_at": p.release_at,
                    "expires_at": p.expires_at,
                    "access_duration_days": p.access_duration_days,
                    "release_request_id": req.id if req else None,
                    "release_status": req.status if req else "Locked",
                }
            )
    return results
