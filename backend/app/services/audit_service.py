import hashlib
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy import desc, text
from sqlalchemy.orm import Session

from app.models.models import AuditLog

GENESIS_HASH = "0" * 64


def compute_entry_hash(
    sequence_num: int,
    actor_email: str,
    action: str,
    resource: str,
    status: str,
    event_reference: str,
    details: str,
    created_at_iso: str,
    previous_hash: str,
) -> str:
    payload = "|".join(
        [
            str(sequence_num),
            actor_email,
            action,
            resource,
            status,
            event_reference,
            details,
            created_at_iso,
            previous_hash,
        ]
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def record_audit_event(
    db: Session,
    *,
    user_id: Optional[str],
    actor_email: str,
    action: str,
    resource: str,
    status: str = "Success",
    details: str = "",
    event_reference: Optional[str] = None,
) -> AuditLog:
    # Serialize sequence_num allocation on PostgreSQL to prevent concurrent 500s
    if db.bind and db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(98421001)"))

    last_entry = db.query(AuditLog).order_by(desc(AuditLog.sequence_num)).first()
    next_seq = (last_entry.sequence_num + 1) if last_entry else 1
    prev_hash = last_entry.entry_hash if last_entry else GENESIS_HASH
    ref = event_reference or f"EVT-{uuid.uuid4().hex[:10].upper()}"
    created_at = datetime.now(timezone.utc)
    created_at_iso = created_at.isoformat()

    entry_hash = compute_entry_hash(
        sequence_num=next_seq,
        actor_email=actor_email,
        action=action,
        resource=resource,
        status=status,
        event_reference=ref,
        details=details,
        created_at_iso=created_at_iso,
        previous_hash=prev_hash,
    )

    log = AuditLog(
        sequence_num=next_seq,
        user_id=user_id,
        actor_email=actor_email,
        action=action,
        resource=resource,
        status=status,
        event_reference=ref,
        details=details,
        previous_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=created_at,
    )
    db.add(log)
    db.flush()
    return log


def verify_audit_chain(db: Session) -> Dict:
    entries: List[AuditLog] = db.query(AuditLog).order_by(AuditLog.sequence_num.asc()).all()
    if not entries:
        return {"valid": True, "total_entries": 0, "broken_sequence": None, "message": "Audit log is empty."}

    expected_prev = GENESIS_HASH
    for entry in entries:
        if entry.previous_hash != expected_prev:
            return {
                "valid": False,
                "total_entries": len(entries),
                "broken_sequence": entry.sequence_num,
                "message": f"Chain link mismatch at sequence #{entry.sequence_num}.",
            }
        created_at = entry.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        recomputed = compute_entry_hash(
            sequence_num=entry.sequence_num,
            actor_email=entry.actor_email,
            action=entry.action,
            resource=entry.resource,
            status=entry.status,
            event_reference=entry.event_reference,
            details=entry.details,
            created_at_iso=created_at.isoformat(),
            previous_hash=entry.previous_hash,
        )
        if entry.entry_hash != recomputed:
            return {
                "valid": False,
                "total_entries": len(entries),
                "broken_sequence": entry.sequence_num,
                "message": f"Hash mismatch detected at sequence #{entry.sequence_num}.",
            }
        expected_prev = entry.entry_hash

    return {
        "valid": True,
        "total_entries": len(entries),
        "broken_sequence": None,
        "message": f"All {len(entries)} audit log entries verified with intact SHA-256 hash chain.",
    }
