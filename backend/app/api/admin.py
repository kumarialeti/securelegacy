from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.models import AuditLog, DigitalAsset, ReleaseRequest, User
from app.schemas.schemas import AdminUserStatusUpdate
from app.services.audit_service import record_audit_event, verify_audit_chain

router = APIRouter(prefix="/api/admin", tags=["Administration"])


@router.get("/overview")
def admin_overview(
    current_user: User = Depends(require_roles(["Admin"])),
    db: Session = Depends(get_db),
):
    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.status == "Active").count()
    suspended_users = db.query(User).filter(User.status == "Suspended").count()
    total_encrypted_assets = db.query(DigitalAsset).count()
    total_release_requests = db.query(ReleaseRequest).count()
    failed_events = db.query(AuditLog).filter(AuditLog.status.in_(["Failed", "Denied"])).count()

    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    chain_status = verify_audit_chain(db)

    return {
        "total_users": total_users,
        "active_users": active_users,
        "suspended_users": suspended_users,
        "total_encrypted_assets": total_encrypted_assets,
        "total_release_requests": total_release_requests,
        "security_alerts_count": failed_events,
        "system_health": {
            "database": "Healthy" if db_ok else "Unavailable",
            "audit_chain": "Intact" if chain_status["valid"] else "Tamper Alert",
            "encryption_engine": "AES-256-GCM + Argon2id",
            "key_privacy_guarantee": "Admins have zero access to private keys or decrypted files",
        },
    }


@router.get("/users")
def list_all_users(
    current_user: User = Depends(require_roles(["Admin"])),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role_obj.name if u.role_obj else "Unknown",
            "status": u.status,
            "last_login_at": u.last_login_at,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.put("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: AdminUserStatusUpdate,
    current_user: User = Depends(require_roles(["Admin"])),
    db: Session = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot suspend your own administrator account.")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    target.status = payload.status
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="ADMIN_USER_STATUS_CHANGE",
        resource=f"User:{target.email}",
        status="Success",
        details=f"Status set to {payload.status}",
    )
    db.commit()
    return {"message": f"User status updated to {payload.status}.", "status": target.status}


@router.get("/security-events")
def security_events(
    current_user: User = Depends(require_roles(["Admin"])),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AuditLog)
        .filter(AuditLog.status.in_(["Failed", "Denied"]) | AuditLog.action.ilike("%ADMIN%") | AuditLog.action.ilike("%TRIGGER%"))
        .order_by(AuditLog.sequence_num.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": r.id,
            "sequence_num": r.sequence_num,
            "actor_email": r.actor_email,
            "action": r.action,
            "resource": r.resource,
            "status": r.status,
            "event_reference": r.event_reference,
            "details": r.details,
            "created_at": r.created_at,
        }
        for r in rows
    ]
