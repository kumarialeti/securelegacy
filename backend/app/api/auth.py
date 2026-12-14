import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import sha256_hex
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.models import (
    Beneficiary,
    CheckInRecord,
    DigitalAsset,
    Notification,
    ReleaseRequest,
    TriggerConfiguration,
    Trustee,
    User,
    UserRole,
)
from app.schemas.schemas import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserOut,
    UserProfileUpdate,
)
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _to_user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role_obj.name if user.role_obj else "Owner",
        status=user.status,
        is_verified=user.is_verified,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
    )


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    role_obj = db.query(UserRole).filter(UserRole.name == payload.role).first()
    if not role_obj:
        role_obj = UserRole(name=payload.role, description=f"{payload.role} role")
        db.add(role_obj)
        db.flush()

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role_id=role_obj.id,
        status="Active",
        is_verified=True,
    )
    db.add(user)
    db.flush()

    # Beneficiaries and Trustees link their accounts strictly via verified single-use invitations.
    if payload.role == "Owner":
        # Create default trigger configuration for Owner
        trig = TriggerConfiguration(
            owner_id=user.id,
            trigger_type="inactivity",
            inactivity_days=30,
            reminder_interval_days=7,
            required_trustee_k=2,
            status="Monitoring",
        )
        db.add(trig)

    record_audit_event(
        db,
        user_id=user.id,
        actor_email=user.email,
        action="USER_REGISTER",
        resource=f"User:{user.id}",
        status="Success",
        details=f"Registered account with role {payload.role}",
    )
    create_notification(
        db,
        user_id=user.id,
        category="Security",
        title="Welcome to LegacyGuard",
        message=f"Your {payload.role} account is active and protected with Argon2id authentication.",
        send_email=False,
    )
    db.commit()
    db.refresh(user)
    return _to_user_out(user)


@router.post("/login", response_model=AuthResponse)
def login_user(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_event(
            db,
            user_id=user.id if user else None,
            actor_email=email,
            action="USER_LOGIN",
            resource="AuthSession",
            status="Failed",
            details="Invalid credentials",
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if user.status != "Active":
        record_audit_event(
            db,
            user_id=user.id,
            actor_email=email,
            action="USER_LOGIN",
            resource="AuthSession",
            status="Denied",
            details="Suspended account attempted login",
        )
        db.commit()
        raise HTTPException(status_code=403, detail="Your account is suspended. Contact an administrator.")

    user.last_login_at = datetime.now(timezone.utc)
    role_name = user.role_obj.name if user.role_obj else "Owner"
    token = create_access_token(user_id=user.id, role=role_name)

    record_audit_event(
        db,
        user_id=user.id,
        actor_email=user.email,
        action="USER_LOGIN",
        resource="AuthSession",
        status="Success",
        details=f"Signed in as {role_name}",
    )
    db.commit()
    db.refresh(user)
    return AuthResponse(access_token=token, user=_to_user_out(user))


@router.post("/logout")
def logout_user(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="USER_LOGOUT",
        resource="AuthSession",
        status="Success",
        details="User signed out",
    )
    db.commit()
    return {"message": "Signed out successfully."}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    token_preview = None
    if user:
        raw_token = secrets.token_urlsafe(24)
        user.reset_token_hash = sha256_hex(raw_token.encode("utf-8"))
        user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
        token_preview = raw_token
        record_audit_event(
            db,
            user_id=user.id,
            actor_email=user.email,
            action="PASSWORD_RESET_REQUEST",
            resource=f"User:{user.id}",
            status="Success",
            details="Password reset token generated",
        )
        db.commit()

    settings = get_settings()
    return {
        "message": "If an account exists for that email, a password reset token has been generated.",
        "reset_token_preview": token_preview if settings.APP_ENV == "development" else None,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = sha256_hex(payload.token.encode("utf-8"))
    user = db.query(User).filter(User.reset_token_hash == token_hash).first()
    now = datetime.now(timezone.utc)
    expires_at = user.reset_token_expires_at if user else None
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if not user or not expires_at or expires_at < now:
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token.")

    user.password_hash = hash_password(payload.new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    record_audit_event(
        db,
        user_id=user.id,
        actor_email=user.email,
        action="PASSWORD_RESET_COMPLETE",
        resource=f"User:{user.id}",
        status="Success",
        details="Password updated via reset token",
    )
    db.commit()
    return {"message": "Password has been reset successfully."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return _to_user_out(current_user)


@router.put("/me", response_model=UserOut)
def update_me(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.full_name = payload.full_name.strip()
    record_audit_event(
        db,
        user_id=current_user.id,
        actor_email=current_user.email,
        action="PROFILE_UPDATE",
        resource=f"User:{current_user.id}",
        status="Success",
        details="Updated profile name",
    )
    db.commit()
    db.refresh(current_user)
    return _to_user_out(current_user)


@router.get("/owner-overview")
def owner_overview(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if (current_user.role_obj.name if current_user.role_obj else "") != "Owner":
        raise HTTPException(status_code=403, detail="Owner access required.")

    total_assets = db.query(DigitalAsset).filter(DigitalAsset.owner_id == current_user.id).count()
    active_beneficiaries = (
        db.query(Beneficiary)
        .filter(Beneficiary.owner_id == current_user.id, Beneficiary.invitation_status != "Revoked")
        .count()
    )
    registered_trustees = (
        db.query(Trustee)
        .filter(Trustee.owner_id == current_user.id, Trustee.invitation_status != "Revoked")
        .count()
    )
    pending_approvals = (
        db.query(ReleaseRequest)
        .filter(
            ReleaseRequest.owner_id == current_user.id,
            ReleaseRequest.status.in_(["Trigger Pending", "Verification Pending", "Trustee Approval Pending"]),
        )
        .count()
    )
    trigger = db.query(TriggerConfiguration).filter(TriggerConfiguration.owner_id == current_user.id).first()
    last_checkin = (
        db.query(CheckInRecord)
        .filter(CheckInRecord.owner_id == current_user.id)
        .order_by(CheckInRecord.checked_in_at.desc())
        .first()
    )
    unread_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )

    return {
        "total_assets": total_assets,
        "active_beneficiaries": active_beneficiaries,
        "registered_trustees": registered_trustees,
        "pending_approvals": pending_approvals,
        "vault_security_status": "AES-256-GCM + Argon2id Active",
        "last_check_in_at": (
            last_checkin.checked_in_at
            if last_checkin
            else (trigger.last_check_in_at if trigger else current_user.created_at)
        ),
        "trigger_status": trigger.status if trigger else "Monitoring",
        "scheduled_release_at": trigger.scheduled_release_at if trigger else None,
        "unread_notifications": unread_notifications,
    }
