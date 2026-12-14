from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import (
    CheckInRecord,
    ReleaseRequest,
    TriggerConfiguration,
    Trustee,
    User,
)
from app.schemas.schemas import CheckInRequest, TriggerUpdate
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/triggers", tags=["Triggers & Check-In"])


def _get_or_create_trigger(owner_id: str, db: Session) -> TriggerConfiguration:
    cfg = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == owner_id).first()
    if not cfg:
        cfg = TriggerConfiguration(
            owner_id=owner_id,
            trigger_type="inactivity",
            inactivity_days=30,
            reminder_interval_days=7,
            required_trustee_k=2,
            status="Monitoring",
        )
        db.add(cfg)
        db.flush()
    return cfg


@router.get("")
def get_trigger_status(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    cfg = _get_or_create_trigger(current_user.id, db)
    history = (
        db.query(CheckInRecord)
        .filter(CheckInRecord.owner_id == current_user.id)
        .order_by(CheckInRecord.checked_in_at.desc())
        .limit(20)
        .all()
    )
    db.commit()
    return {
        "configuration": {
            "id": cfg.id,
            "trigger_type": cfg.trigger_type,
            "inactivity_days": cfg.inactivity_days,
            "reminder_interval_days": cfg.reminder_interval_days,
            "scheduled_release_at": cfg.scheduled_release_at,
            "required_trustee_k": cfg.required_trustee_k,
            "status": cfg.status,
            "last_check_in_at": cfg.last_check_in_at,
            "activated_at": cfg.activated_at,
        },
        "check_in_history": [
            {
                "id": h.id,
                "check_in_method": h.check_in_method,
                "note": h.note,
                "checked_in_at": h.checked_in_at,
            }
            for h in history
        ],
    }


@router.put("")
def update_trigger(
    payload: TriggerUpdate,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    cfg = _get_or_create_trigger(current_user.id, db)
    cfg.trigger_type = payload.trigger_type
    cfg.inactivity_days = payload.inactivity_days
    cfg.reminder_interval_days = payload.reminder_interval_days
    cfg.scheduled_release_at = payload.scheduled_release_at
    cfg.required_trustee_k = payload.required_trustee_k

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="TRIGGER_UPDATE",
        resource=f"Trigger:{cfg.id}",
        status="Success",
        details=f"Type={cfg.trigger_type}, Inactivity={cfg.inactivity_days}d, Quorum k={cfg.required_trustee_k}",
    )
    db.commit()
    db.refresh(cfg)
    return {"message": "Trigger configuration updated.", "status": cfg.status}


@router.post("/check-in")
def owner_check_in(
    payload: CheckInRequest,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    cfg = _get_or_create_trigger(current_user.id, db)
    now = datetime.now(timezone.utc)
    cfg.last_check_in_at = now
    if cfg.status == "Triggered":
        cfg.status = "Monitoring"
        cfg.activated_at = None

    rec = CheckInRecord(
        owner_id=current_user.id,
        trigger_config_id=cfg.id,
        check_in_method="manual_dashboard",
        note=payload.note.strip(),
        checked_in_at=now,
    )
    db.add(rec)

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="OWNER_CHECK_IN",
        resource=f"Trigger:{cfg.id}",
        status="Success",
        details=payload.note.strip(),
    )
    db.commit()
    return {"message": "Check-in recorded. Monitoring timer reset.", "checked_in_at": now}


@router.post("/activate")
def activate_trigger(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    """
    Initiates the verification workflow when a trigger condition is met.
    Important: Inactivity alone never releases files; it initiates verification & trustee approval.
    """
    cfg = _get_or_create_trigger(current_user.id, db)
    now = datetime.now(timezone.utc)
    cfg.status = "Triggered"
    cfg.activated_at = now

    # Mark pending release requests as Verification Pending if they were Locked/Trigger Pending
    pending_reqs = (
        db.query(ReleaseRequest)
        .filter(
            ReleaseRequest.owner_id == current_user.id,
            ReleaseRequest.status.in_(["Locked", "Trigger Pending"]),
        )
        .all()
    )
    for req in pending_reqs:
        req.trigger_satisfied = True
        req.status = "Verification Pending"

    # Notify owner and verified trustees
    create_notification(
        db,
        user_id=current_user.id,
        category="Trigger",
        title="Trigger Activated — Verification Initiated",
        message="Your legacy trigger is active. No assets will be released without verification and trustee approval. You may cancel anytime.",
    )
    trustees = (
        db.query(Trustee)
        .filter(Trustee.owner_id == current_user.id, Trustee.user_id.isnot(None), Trustee.invitation_status != "Revoked")
        .all()
    )
    for tr in trustees:
        create_notification(
            db,
            user_id=tr.user_id,
            category="Trigger",
            title="Owner Trigger Activated",
            message=f"Trigger activated for {current_user.full_name}. Verification workflow has started.",
        )

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="TRIGGER_ACTIVATE",
        resource=f"Trigger:{cfg.id}",
        status="Success",
        details="Trigger activated; verification workflow initiated",
    )
    db.commit()
    return {"message": "Trigger activated. Verification workflow initiated.", "status": cfg.status}


@router.post("/cancel")
def cancel_trigger(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    cfg = _get_or_create_trigger(current_user.id, db)
    cfg.status = "Cancelled"
    cfg.activated_at = None

    active_reqs = (
        db.query(ReleaseRequest)
        .filter(
            ReleaseRequest.owner_id == current_user.id,
            ReleaseRequest.status.in_(["Trigger Pending", "Verification Pending", "Trustee Approval Pending", "Approved"]),
        )
        .all()
    )
    for req in active_reqs:
        req.status = "Cancelled"
        req.trigger_satisfied = False

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="TRIGGER_CANCEL",
        resource=f"Trigger:{cfg.id}",
        status="Success",
        details="Owner cancelled active trigger and pending release requests",
    )
    db.commit()
    return {"message": "Trigger and pending release requests cancelled.", "status": cfg.status}
