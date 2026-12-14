from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import AuditLog, User
from app.services.audit_service import verify_audit_chain

router = APIRouter(prefix="/api/audit", tags=["Audit Logs"])


@router.get("")
def list_audit_logs(
    search: Optional[str] = None,
    action: Optional[str] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    role = current_user.role_obj.name if current_user.role_obj else ""
    query = db.query(AuditLog)
    if role != "Admin":
        query = query.filter((AuditLog.user_id == current_user.id) | (AuditLog.actor_email == current_user.email))

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            AuditLog.action.ilike(term)
            | AuditLog.resource.ilike(term)
            | AuditLog.actor_email.ilike(term)
            | AuditLog.event_reference.ilike(term)
        )
    if action and action != "All":
        query = query.filter(AuditLog.action == action)
    if status_filter and status_filter != "All":
        query = query.filter(AuditLog.status == status_filter)
    if date_from:
        query = query.filter(AuditLog.created_at >= date_from)
    if date_to:
        query = query.filter(AuditLog.created_at <= date_to)

    rows = query.order_by(AuditLog.sequence_num.desc()).limit(limit).all()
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
            "entry_hash": r.entry_hash,
            "previous_hash": r.previous_hash,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.get("/verify")
def verify_chain(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return verify_audit_chain(db)
