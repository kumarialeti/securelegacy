import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import sha256_hex
from app.core.database import get_db
from app.core.email import build_invitation_email, send_email_with_status
from app.core.security import create_access_token, hash_password, require_roles, verify_password
from app.models.models import (
    AccessPolicy,
    Beneficiary,
    Invitation,
    Trustee,
    User,
    UserRole,
)
from app.schemas.schemas import (
    InvitationAcceptRequest,
    InvitationOtpConfirmRequest,
    InvitationTokenRequest,
)
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/invitations", tags=["Invitations"])


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _sync_expiry(inv: Invitation, db: Session) -> None:
    now = datetime.now(timezone.utc)
    exp = _ensure_utc(inv.expires_at)
    if inv.status in ("Pending", "Email delivery failed") and exp and exp < now:
        inv.status = "Expired"
        if inv.beneficiary_id:
            b = db.query(Beneficiary).filter(Beneficiary.id == inv.beneficiary_id).first()
            if b and b.invitation_status in ("Pending", "Invited", "Email delivery failed"):
                b.invitation_status = "Expired"
        if inv.trustee_id:
            t = db.query(Trustee).filter(Trustee.id == inv.trustee_id).first()
            if t and t.invitation_status in ("Pending", "Invited", "Email delivery failed"):
                t.invitation_status = "Expired"


def create_and_send_invitation(
    db: Session,
    *,
    owner: User,
    role: str,
    invited_name: str,
    invited_email: str,
    personal_message: str = "",
    beneficiary_id: Optional[str] = None,
    trustee_id: Optional[str] = None,
) -> Invitation:
    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    token_hash = sha256_hex(raw_token.encode("utf-8"))
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.INVITATION_EXPIRE_HOURS)

    accept_url = f"{settings.FRONTEND_URL.rstrip('/')}/accept-invitation?token={raw_token}"
    expires_str = expires_at.strftime("%Y-%m-%d %H:%M UTC")
    text_body, html_body = build_invitation_email(
        invited_name=invited_name,
        owner_name=owner.full_name,
        role=role,
        accept_url=accept_url,
        expires_at_str=expires_str,
        personal_message=personal_message,
    )

    sent_ok, delivery_msg = send_email_with_status(
        to_email=invited_email,
        subject="You have been invited to LEGACYGUARD",
        text_body=text_body,
        html_body=html_body,
    )

    inv_status = "Pending" if sent_ok else "Email delivery failed"
    inv = Invitation(
        owner_id=owner.id,
        role=role,
        beneficiary_id=beneficiary_id,
        trustee_id=trustee_id,
        invited_name=invited_name,
        invited_email=invited_email,
        personal_message=personal_message.strip(),
        token_hash=token_hash,
        status=inv_status,
        email_delivery_status="Sent" if sent_ok else "Failed",
        email_error=None if sent_ok else delivery_msg[:250],
        expires_at=expires_at,
    )
    db.add(inv)
    db.flush()

    record_audit_event(
        db,
        user_id=owner.id,
        actor_email=owner.email,
        action="INVITATION_CREATE" if sent_ok else "INVITATION_EMAIL_FAILED",
        resource=f"Invitation:{role}:{invited_email}",
        status="Success" if sent_ok else "Failed",
        details=delivery_msg,
    )
    return inv


@router.get("")
def list_owner_invitations(
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    invs = (
        db.query(Invitation)
        .filter(Invitation.owner_id == current_user.id)
        .order_by(Invitation.created_at.desc())
        .all()
    )
    for inv in invs:
        _sync_expiry(inv, db)
    db.commit()
    return [
        {
            "id": i.id,
            "role": i.role,
            "invited_name": i.invited_name,
            "invited_email": i.invited_email,
            "status": i.status,
            "email_delivery_status": i.email_delivery_status,
            "email_error": i.email_error,
            "email_verified": i.email_verified,
            "expires_at": i.expires_at,
            "accepted_at": i.accepted_at,
            "created_at": i.created_at,
        }
        for i in invs
    ]


@router.post("/{invitation_id}/resend")
def resend_invitation(
    invitation_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    inv = db.query(Invitation).filter(Invitation.id == invitation_id, Invitation.owner_id == current_user.id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found.")
    if inv.status == "Accepted":
        raise HTTPException(status_code=400, detail="Invitation has already been accepted.")
    if inv.status == "Revoked":
        raise HTTPException(status_code=400, detail="Revoked invitations cannot be resent.")

    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    inv.token_hash = sha256_hex(raw_token.encode("utf-8"))
    inv.expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.INVITATION_EXPIRE_HOURS)
    inv.otp_hash = None
    inv.otp_expires_at = None
    inv.email_verified = False

    accept_url = f"{settings.FRONTEND_URL.rstrip('/')}/accept-invitation?token={raw_token}"
    expires_str = inv.expires_at.strftime("%Y-%m-%d %H:%M UTC")
    text_body, html_body = build_invitation_email(
        invited_name=inv.invited_name,
        owner_name=current_user.full_name,
        role=inv.role,
        accept_url=accept_url,
        expires_at_str=expires_str,
        personal_message=inv.personal_message,
    )
    sent_ok, delivery_msg = send_email_with_status(
        to_email=inv.invited_email,
        subject="You have been invited to LEGACYGUARD",
        text_body=text_body,
        html_body=html_body,
    )

    inv.status = "Pending" if sent_ok else "Email delivery failed"
    inv.email_delivery_status = "Sent" if sent_ok else "Failed"
    inv.email_error = None if sent_ok else delivery_msg[:250]

    if inv.beneficiary_id:
        b = db.query(Beneficiary).filter(Beneficiary.id == inv.beneficiary_id).first()
        if b:
            b.invitation_status = inv.status
    if inv.trustee_id:
        t = db.query(Trustee).filter(Trustee.id == inv.trustee_id).first()
        if t:
            t.invitation_status = inv.status

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="INVITATION_RESEND" if sent_ok else "INVITATION_RESEND_FAILED",
        resource=f"Invitation:{inv.role}:{inv.invited_email}",
        status="Success" if sent_ok else "Failed",
        details=delivery_msg,
    )
    db.commit()
    return {
        "id": inv.id,
        "status": inv.status,
        "email_delivery_status": inv.email_delivery_status,
        "email_error": inv.email_error,
        "expires_at": inv.expires_at,
    }


@router.post("/{invitation_id}/revoke")
def revoke_invitation(
    invitation_id: str,
    current_user: User = Depends(require_roles(["Owner"])),
    db: Session = Depends(get_db),
):
    inv = db.query(Invitation).filter(Invitation.id == invitation_id, Invitation.owner_id == current_user.id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found.")

    inv.status = "Revoked"
    if inv.beneficiary_id:
        b = db.query(Beneficiary).filter(Beneficiary.id == inv.beneficiary_id).first()
        if b:
            b.invitation_status = "Revoked"
            b.is_verified = False
            db.query(AccessPolicy).filter(AccessPolicy.beneficiary_id == b.id).update({"is_active": False})
    if inv.trustee_id:
        t = db.query(Trustee).filter(Trustee.id == inv.trustee_id).first()
        if t:
            t.invitation_status = "Revoked"
            t.is_verified = False

    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="INVITATION_REVOKE",
        resource=f"Invitation:{inv.role}:{inv.invited_email}",
        status="Success",
        details="Owner revoked invitation",
    )
    db.commit()
    return {"message": "Invitation revoked.", "status": inv.status}


def _get_valid_invitation_by_token(token: str, db: Session) -> Invitation:
    token_hash = sha256_hex(token.strip().encode("utf-8"))
    inv = db.query(Invitation).filter(Invitation.token_hash == token_hash).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invalid invitation token.")
    _sync_expiry(inv, db)
    if inv.status == "Revoked":
        db.commit()
        raise HTTPException(status_code=400, detail="This invitation has been revoked by the owner.")
    if inv.status == "Accepted":
        db.commit()
        raise HTTPException(status_code=400, detail="This invitation has already been used.")
    if inv.status == "Expired":
        db.commit()
        raise HTTPException(status_code=400, detail="This invitation has expired. Ask the owner to resend it.")
    return inv


@router.get("/validate/{token}")
def validate_invitation(token: str, db: Session = Depends(get_db)):
    inv = _get_valid_invitation_by_token(token, db)
    owner = db.query(User).filter(User.id == inv.owner_id).first()
    existing_user = db.query(User).filter(User.email == inv.invited_email).first()
    return {
        "valid": True,
        "role": inv.role,
        "invited_name": inv.invited_name,
        "invited_email": inv.invited_email,
        "owner_name": owner.full_name if owner else "Vault Owner",
        "personal_message": inv.personal_message,
        "expires_at": inv.expires_at,
        "email_verified": inv.email_verified,
        "existing_account": existing_user is not None,
        "status": inv.status,
    }


@router.post("/verify-email/request")
def request_email_verification_otp(payload: InvitationTokenRequest, db: Session = Depends(get_db)):
    inv = _get_valid_invitation_by_token(payload.token, db)
    otp = f"{secrets.randbelow(900000) + 100000}"
    inv.otp_hash = sha256_hex(otp.encode("utf-8"))
    inv.otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)

    text_body = (
        f"LEGACYGUARD Email Ownership Verification\n\n"
        f"Your 6-digit verification code is: {otp}\n\n"
        f"This code expires in 15 minutes. Enter it on the invitation acceptance page to verify ownership of {inv.invited_email}."
    )
    sent_ok, delivery_msg = send_email_with_status(
        to_email=inv.invited_email,
        subject="LEGACYGUARD — Email Verification Code",
        text_body=text_body,
    )
    if not sent_ok:
        db.commit()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=delivery_msg)

    db.commit()
    return {"message": f"Verification code sent to {inv.invited_email}."}


@router.post("/verify-email/confirm")
def confirm_email_verification_otp(payload: InvitationOtpConfirmRequest, db: Session = Depends(get_db)):
    inv = _get_valid_invitation_by_token(payload.token, db)
    now = datetime.now(timezone.utc)
    otp_exp = _ensure_utc(inv.otp_expires_at)

    if not inv.otp_hash or not otp_exp or otp_exp < now:
        raise HTTPException(status_code=400, detail="Verification code has expired. Please request a new one.")
    if sha256_hex(payload.otp.encode("utf-8")) != inv.otp_hash:
        raise HTTPException(status_code=400, detail="Invalid verification code.")

    inv.email_verified = True
    inv.otp_hash = None
    inv.otp_expires_at = None

    record_audit_event(
        db,
        user_id=None,
        actor_email=inv.invited_email,
        action="INVITATION_EMAIL_VERIFIED",
        resource=f"Invitation:{inv.role}:{inv.invited_email}",
        status="Success",
        details="Email ownership verified via OTP",
    )
    db.commit()
    return {"message": "Email ownership verified.", "email_verified": True}


@router.post("/accept")
def accept_invitation(payload: InvitationAcceptRequest, db: Session = Depends(get_db)):
    inv = _get_valid_invitation_by_token(payload.token, db)
    if not inv.email_verified:
        raise HTTPException(status_code=400, detail="Please verify ownership of the invited email address first.")

    email = inv.invited_email.lower().strip()
    existing_user = db.query(User).filter(User.email == email).first()

    if existing_user:
        existing_role = existing_user.role_obj.name if existing_user.role_obj else ""
        if existing_role != inv.role:
            raise HTTPException(
                status_code=400,
                detail=f"An account with {email} already exists with role {existing_role}. Beneficiary and Trustee roles must remain separate.",
            )
        if not verify_password(payload.password, existing_user.password_hash):
            raise HTTPException(status_code=401, detail="Incorrect password for existing account.")
        user = existing_user
    else:
        role_obj = db.query(UserRole).filter(UserRole.name == inv.role).first()
        if not role_obj:
            role_obj = UserRole(name=inv.role, description=f"{inv.role} role")
            db.add(role_obj)
            db.flush()
        user = User(
            full_name=(payload.full_name or inv.invited_name).strip(),
            email=email,
            password_hash=hash_password(payload.password),
            role_id=role_obj.id,
            status="Active",
            is_verified=True,
        )
        db.add(user)
        db.flush()

    now = datetime.now(timezone.utc)
    inv.status = "Accepted"
    inv.accepted_at = now
    inv.accepted_user_id = user.id

    if inv.beneficiary_id:
        b = db.query(Beneficiary).filter(Beneficiary.id == inv.beneficiary_id).first()
        if b:
            b.user_id = user.id
            b.is_verified = True
            b.invitation_status = "Accepted"
    if inv.trustee_id:
        t = db.query(Trustee).filter(Trustee.id == inv.trustee_id).first()
        if t:
            t.user_id = user.id
            t.is_verified = True
            t.invitation_status = "Accepted"

    create_notification(
        db,
        user_id=inv.owner_id,
        category=inv.role,
        title=f"{inv.role} Invitation Accepted",
        message=f"{user.full_name} ({email}) verified their email and accepted your {inv.role} invitation.",
        send_email=False,
    )
    record_audit_event(
        db,
        user_id=user.id,
        actor_email=email,
        action="INVITATION_ACCEPT",
        resource=f"Invitation:{inv.role}:{email}",
        status="Success",
        details="Account linked and invitation accepted",
    )

    access_token = create_access_token(user_id=user.id, role=inv.role)
    db.commit()
    db.refresh(user)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": inv.role,
            "status": user.status,
            "is_verified": user.is_verified,
            "last_login_at": user.last_login_at,
            "created_at": user.created_at,
        },
    }
