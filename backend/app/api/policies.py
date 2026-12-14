from datetime import timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import AccessPolicy, Beneficiary, DigitalAsset, User
from app.schemas.schemas import AccessPolicyCreate, AccessPolicyOut, AccessPolicyUpdate
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/api/policies", tags=["Access Policies"])


def _to_policy_out(policy: AccessPolicy, db: Session) -> AccessPolicyOut:
    asset = db.query(DigitalAsset).filter(DigitalAsset.id == policy.asset_id).first()
    ben = db.query(Beneficiary).filter(Beneficiary.id == policy.beneficiary_id).first()
    return AccessPolicyOut(
        id=policy.id,
        asset_id=policy.asset_id,
        asset_name=asset.name if asset else "Unknown Asset",
        beneficiary_id=policy.beneficiary_id,
        beneficiary_name=ben.full_name if ben else "Unknown Beneficiary",
        beneficiary_email=ben.email if ben else "",
        permission_scope=policy.permission_scope,
        release_at=policy.release_at,
        expires_at=policy.expires_at,
        access_duration_days=policy.access_duration_days,
        is_active=policy.is_active,
        created_at=policy.created_at,
    )


@router.get("", response_model=List[AccessPolicyOut])
def list_policies(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    policies = (
        db.query(AccessPolicy)
        .filter(AccessPolicy.owner_id == current_user.id)
        .order_by(AccessPolicy.created_at.desc())
        .all()
    )
    return [_to_policy_out(p, db) for p in policies]


@router.post("", response_model=AccessPolicyOut, status_code=status.HTTP_201_CREATED)
def create_policy(
    payload: AccessPolicyCreate,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    asset = db.query(DigitalAsset).filter(
        DigitalAsset.id == payload.asset_id, DigitalAsset.owner_id == current_user.id
    ).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Digital asset not found.")

    ben = db.query(Beneficiary).filter(
        Beneficiary.id == payload.beneficiary_id, Beneficiary.owner_id == current_user.id
    ).first()
    if not ben:
        raise HTTPException(status_code=404, detail="Beneficiary not found.")
    if ben.invitation_status == "Revoked":
        raise HTTPException(status_code=400, detail="Cannot assign policy to a revoked beneficiary.")

    existing = (
        db.query(AccessPolicy)
        .filter(AccessPolicy.asset_id == asset.id, AccessPolicy.beneficiary_id == ben.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="An access policy already exists for this asset and beneficiary.")

    expires_at = (
        payload.release_at + timedelta(days=payload.access_duration_days)
        if payload.release_at
        else None
    )

    policy = AccessPolicy(
        owner_id=current_user.id,
        asset_id=asset.id,
        beneficiary_id=ben.id,
        permission_scope=payload.permission_scope,
        release_at=payload.release_at,
        expires_at=expires_at,
        access_duration_days=payload.access_duration_days,
        is_active=True,
    )
    db.add(policy)
    db.flush()

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="POLICY_CREATE",
        resource=f"Policy:{asset.name}->{ben.email}",
        status="Success",
        details=f"Scope={payload.permission_scope}, Duration={payload.access_duration_days}d",
    )
    db.commit()
    db.refresh(policy)
    return _to_policy_out(policy, db)


@router.put("/{policy_id}", response_model=AccessPolicyOut)
def update_policy(
    policy_id: str,
    payload: AccessPolicyUpdate,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    policy = db.query(AccessPolicy).filter(
        AccessPolicy.id == policy_id, AccessPolicy.owner_id == current_user.id
    ).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Access policy not found.")

    if payload.permission_scope is not None:
        policy.permission_scope = payload.permission_scope
    if payload.release_at is not None:
        policy.release_at = payload.release_at
    if payload.access_duration_days is not None:
        policy.access_duration_days = payload.access_duration_days
    if payload.is_active is not None:
        policy.is_active = payload.is_active
    if policy.release_at:
        policy.expires_at = policy.release_at + timedelta(days=policy.access_duration_days)

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="POLICY_UPDATE",
        resource=f"Policy:{policy.id}",
        status="Success",
        details=f"Active={policy.is_active}, Scope={policy.permission_scope}",
    )
    db.commit()
    db.refresh(policy)
    return _to_policy_out(policy, db)


@router.delete("/{policy_id}")
def delete_policy(
    policy_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    policy = db.query(AccessPolicy).filter(
        AccessPolicy.id == policy_id, AccessPolicy.owner_id == current_user.id
    ).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Access policy not found.")

    db.delete(policy)
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="POLICY_DELETE",
        resource=f"Policy:{policy_id}",
        status="Success",
        details="Access policy removed",
    )
    db.commit()
    return {"message": "Access policy deleted."}
