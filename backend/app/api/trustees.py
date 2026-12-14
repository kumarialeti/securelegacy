from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.invitations import _sync_expiry, create_and_send_invitation
from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import (
    DigitalAsset,
    Invitation,
    ReleaseRequest,
    TriggerConfiguration,
    Trustee,
    TrusteeApproval,
    TrusteeKeyShare,
    User,
)
from app.schemas.schemas import TrusteeCreate, TrusteeOut
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/api/trustees", tags=["Trustees"])


def _to_trustee_out(tr: Trustee, db: Session) -> TrusteeOut:
    inv = (
        db.query(Invitation)
        .filter(Invitation.trustee_id == tr.id)
        .order_by(Invitation.created_at.desc())
        .first()
    )
    if inv:
        _sync_expiry(inv, db)
    return TrusteeOut(
        id=tr.id,
        owner_id=tr.owner_id,
        user_id=tr.user_id,
        full_name=tr.full_name,
        email=tr.email,
        responsibility=tr.responsibility,
        invitation_status=inv.status if inv else tr.invitation_status,
        is_verified=tr.is_verified,
        share_index=tr.share_index,
        created_at=tr.created_at,
        invitation_id=inv.id if inv else None,
        email_delivery_status=inv.email_delivery_status if inv else None,
        email_error=inv.email_error if inv else None,
        expires_at=inv.expires_at if inv else None,
    )


@router.get("", response_model=List[TrusteeOut])
def list_trustees(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Trustee)
        .filter(Trustee.owner_id == current_user.id)
        .order_by(Trustee.created_at.asc())
        .all()
    )
    out = [_to_trustee_out(r, db) for r in rows]
    db.commit()
    return out


@router.post("", response_model=TrusteeOut, status_code=status.HTTP_201_CREATED)
def create_trustee(
    payload: TrusteeCreate,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    existing = (
        db.query(Trustee)
        .filter(Trustee.owner_id == current_user.id, Trustee.email == email)
        .first()
    )
    if existing and existing.invitation_status != "Revoked":
        raise HTTPException(
            status_code=400,
            detail="An active or pending trustee invitation already exists for this email.",
        )

    count_existing = db.query(Trustee).filter(Trustee.owner_id == current_user.id).count()
    if existing and existing.invitation_status == "Revoked":
        trustee = existing
        trustee.full_name = payload.full_name.strip()
        trustee.responsibility = payload.responsibility.strip()
        trustee.user_id = None
        trustee.is_verified = False
    else:
        trustee = Trustee(
            owner_id=current_user.id,
            user_id=None,
            full_name=payload.full_name.strip(),
            email=email,
            responsibility=payload.responsibility.strip(),
            invitation_status="Pending",
            is_verified=False,
            share_index=count_existing + 1,
        )
        db.add(trustee)
    db.flush()

    inv = create_and_send_invitation(
        db,
        owner=current_user,
        role="Trustee",
        invited_name=trustee.full_name,
        invited_email=email,
        personal_message=payload.personal_message,
        trustee_id=trustee.id,
    )
    trustee.invitation_status = inv.status

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="TRUSTEE_INVITE",
        resource=f"Trustee:{email}",
        status="Success" if inv.email_delivery_status == "Sent" else "Failed",
        details=f"Invitation status={inv.status}",
    )
    db.commit()
    db.refresh(trustee)
    return _to_trustee_out(trustee, db)


@router.post("/{trustee_id}/revoke", response_model=TrusteeOut)
def revoke_trustee(
    trustee_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    trustee = (
        db.query(Trustee)
        .filter(Trustee.id == trustee_id, Trustee.owner_id == current_user.id)
        .first()
    )
    if not trustee:
        raise HTTPException(status_code=404, detail="Trustee not found.")

    trustee.invitation_status = "Revoked"
    trustee.is_verified = False

    invs = db.query(Invitation).filter(Invitation.trustee_id == trustee.id).all()
    for inv in invs:
        inv.status = "Revoked"

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="TRUSTEE_REVOKE",
        resource=f"Trustee:{trustee.email}",
        status="Success",
        details="Trustee appointment revoked",
    )
    db.commit()
    db.refresh(trustee)
    return _to_trustee_out(trustee, db)


# --- Trustee Portal Endpoints ---
@router.get("/portal/requests")
def trustee_portal_requests(
    current_user: User = Depends(require_roles(["Trustee"])),
    db: Session = Depends(get_db),
):
    trustee_records = (
        db.query(Trustee)
        .filter(
            Trustee.user_id == current_user.id,
            Trustee.is_verified.is_(True),
            Trustee.invitation_status != "Revoked",
        )
        .all()
    )
    if not trustee_records:
        return {"appointments": [], "requests": [], "approvals": [], "shares_count": 0}

    owner_ids = list({t.owner_id for t in trustee_records})
    trustee_ids = [t.id for t in trustee_records]

    requests = (
        db.query(ReleaseRequest)
        .filter(ReleaseRequest.owner_id.in_(owner_ids))
        .order_by(ReleaseRequest.created_at.desc())
        .all()
    )

    out_requests = []
    for req in requests:
        owner = db.query(User).filter(User.id == req.owner_id).first()
        asset = db.query(DigitalAsset).filter(DigitalAsset.id == req.asset_id).first()
        trig = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == req.owner_id).first()
        my_approval = (
            db.query(TrusteeApproval)
            .filter(
                TrusteeApproval.release_request_id == req.id,
                TrusteeApproval.trustee_id.in_(trustee_ids),
            )
            .first()
        )
        out_requests.append(
            {
                "id": req.id,
                "owner_name": owner.full_name if owner else "Owner",
                "owner_email": owner.email if owner else "",
                "asset_name": asset.name if asset else "Protected Asset",
                "status": req.status,
                "trigger_status": trig.status if trig else "Unknown",
                "trigger_satisfied": req.trigger_satisfied,
                "verification_satisfied": req.verification_satisfied,
                "required_approvals_k": req.required_approvals_k,
                "received_approvals_count": req.received_approvals_count,
                "reason": req.reason,
                "my_decision": my_approval.decision if my_approval else None,
                "created_at": req.created_at,
            }
        )

    approvals = (
        db.query(TrusteeApproval)
        .filter(TrusteeApproval.trustee_id.in_(trustee_ids))
        .order_by(TrusteeApproval.decided_at.desc())
        .all()
    )
    shares_count = (
        db.query(TrusteeKeyShare)
        .filter(TrusteeKeyShare.trustee_id.in_(trustee_ids))
        .count()
    )

    return {
        "appointments": [
            {
                "id": t.id,
                "owner_id": t.owner_id,
                "responsibility": t.responsibility,
                "share_index": t.share_index,
                "status": t.invitation_status,
            }
            for t in trustee_records
        ],
        "requests": out_requests,
        "approvals": [
            {
                "id": a.id,
                "release_request_id": a.release_request_id,
                "decision": a.decision,
                "comment": a.comment,
                "share_contributed": a.share_contributed,
                "decided_at": a.decided_at,
            }
            for a in approvals
        ],
        "shares_count": shares_count,
    }
