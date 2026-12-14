import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class UserRole(Base):
    """1. User Roles (Owner, Beneficiary, Trustee, Admin)."""
    __tablename__ = "user_roles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(32), unique=True, nullable=False, index=True)
    description = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    users = relationship("User", back_populates="role_obj")


class User(Base):
    """2. Users with independent accounts and Argon2id password hashes."""
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(512), nullable=False)
    role_id = Column(Integer, ForeignKey("user_roles.id", ondelete="RESTRICT"), nullable=False)
    status = Column(String(32), default="Active", nullable=False)  # Active, Suspended
    is_verified = Column(Boolean, default=True, nullable=False)
    reset_token_hash = Column(String(128), nullable=True)
    reset_token_expires_at = Column(DateTime(timezone=True), nullable=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    role_obj = relationship("UserRole", back_populates="users")
    assets = relationship("DigitalAsset", back_populates="owner", cascade="all, delete-orphan")


class Beneficiary(Base):
    """3. Beneficiaries designated by an Owner."""
    __tablename__ = "beneficiaries"
    __table_args__ = (
        UniqueConstraint("owner_id", "email", name="uq_beneficiary_owner_email"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    relationship_label = Column(String(80), nullable=False, default="Family")
    invitation_status = Column(String(32), default="Invited", nullable=False)  # Invited, Verified, Revoked
    verification_code_hash = Column(String(128), nullable=True)
    is_verified = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Trustee(Base):
    """4. Trustees appointed by an Owner for Shamir threshold key recovery."""
    __tablename__ = "trustees"
    __table_args__ = (
        UniqueConstraint("owner_id", "email", name="uq_trustee_owner_email"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    responsibility = Column(String(120), nullable=False, default="Key Custodian")
    invitation_status = Column(String(32), default="Invited", nullable=False)  # Invited, Verified, Revoked
    is_verified = Column(Boolean, default=False, nullable=False)
    share_index = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class DigitalAsset(Base):
    """5. Digital Assets stored in the Owner's encrypted vault."""
    __tablename__ = "digital_assets"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    category = Column(String(80), nullable=False, index=True)
    description = Column(Text, default="", nullable=False)
    file_type = Column(String(120), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    encryption_status = Column(String(32), default="Encrypted", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="assets")
    file_metadata = relationship("EncryptedFileMetadata", back_populates="asset", uselist=False, cascade="all, delete-orphan")
    key_metadata = relationship("EncryptionKeyMetadata", back_populates="asset", uselist=False, cascade="all, delete-orphan")


class EncryptedFileMetadata(Base):
    """6. Encrypted File Metadata (ciphertext path, AES-256-GCM nonce, SHA-256 digest)."""
    __tablename__ = "encrypted_file_metadata"

    id = Column(String(36), primary_key=True, default=new_uuid)
    asset_id = Column(String(36), ForeignKey("digital_assets.id", ondelete="CASCADE"), unique=True, nullable=False)
    storage_filename = Column(String(255), unique=True, nullable=False)
    cipher_algorithm = Column(String(64), default="AES-256-GCM", nullable=False)
    nonce_b64 = Column(String(64), nullable=False)
    plaintext_sha256 = Column(String(64), nullable=False)
    ciphertext_blob = Column(LargeBinary, nullable=True)  # AES-256-GCM ciphertext stored in PostgreSQL BYTEA
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    asset = relationship("DigitalAsset", back_populates="file_metadata")


class EncryptionKeyMetadata(Base):
    """7. Encryption Key Metadata (Argon2id KDF params & Shamir threshold config; never stores plaintext DEK)."""
    __tablename__ = "encryption_key_metadata"

    id = Column(String(36), primary_key=True, default=new_uuid)
    asset_id = Column(String(36), ForeignKey("digital_assets.id", ondelete="CASCADE"), unique=True, nullable=False)
    kdf_algorithm = Column(String(64), default="Argon2id", nullable=False)
    kdf_salt_b64 = Column(String(64), nullable=False)
    key_wrap_nonce_b64 = Column(String(64), nullable=False)
    wrapped_dek_b64 = Column(Text, nullable=False)  # Owner KEK-wrapped DEK for owner-authorized operations
    shamir_threshold_k = Column(Integer, default=2, nullable=False)
    shamir_total_n = Column(Integer, default=3, nullable=False)
    key_version = Column(Integer, default=1, nullable=False)
    is_revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    asset = relationship("DigitalAsset", back_populates="key_metadata")
    trustee_shares = relationship("TrusteeKeyShare", back_populates="key_metadata", cascade="all, delete-orphan")


class TrusteeKeyShare(Base):
    """8. Trustee Key Shares (Shamir shares wrapped per trustee; never sent to unauthorized users)."""
    __tablename__ = "trustee_key_shares"
    __table_args__ = (
        UniqueConstraint("key_metadata_id", "trustee_id", name="uq_share_key_trustee"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    key_metadata_id = Column(String(36), ForeignKey("encryption_key_metadata.id", ondelete="CASCADE"), nullable=False, index=True)
    trustee_id = Column(String(36), ForeignKey("trustees.id", ondelete="CASCADE"), nullable=False, index=True)
    share_index = Column(Integer, nullable=False)
    encrypted_share_b64 = Column(Text, nullable=False)
    share_nonce_b64 = Column(String(64), nullable=False)
    contributed_for_release_id = Column(String(36), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    key_metadata = relationship("EncryptionKeyMetadata", back_populates="trustee_shares")


class AccessPolicy(Base):
    """9. Access Policies mapping Asset <-> Beneficiary with permission scope and release window."""
    __tablename__ = "access_policies"
    __table_args__ = (
        UniqueConstraint("asset_id", "beneficiary_id", name="uq_policy_asset_beneficiary"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_id = Column(String(36), ForeignKey("digital_assets.id", ondelete="CASCADE"), nullable=False, index=True)
    beneficiary_id = Column(String(36), ForeignKey("beneficiaries.id", ondelete="CASCADE"), nullable=False, index=True)
    permission_scope = Column(String(64), default="read_download", nullable=False)  # read_only, read_download
    release_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    access_duration_days = Column(Integer, default=30, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class TriggerConfiguration(Base):
    """10. Trigger Configurations for owner inactivity, scheduled release, or verified event."""
    __tablename__ = "trigger_configurations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    trigger_type = Column(String(64), default="inactivity", nullable=False)  # inactivity, scheduled, verified_event
    inactivity_days = Column(Integer, default=30, nullable=False)
    reminder_interval_days = Column(Integer, default=7, nullable=False)
    scheduled_release_at = Column(DateTime(timezone=True), nullable=True)
    required_trustee_k = Column(Integer, default=2, nullable=False)
    status = Column(String(32), default="Monitoring", nullable=False)  # Monitoring, Triggered, Cancelled
    last_check_in_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    activated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class CheckInRecord(Base):
    """11. Check-In Records logging periodic owner check-ins and trigger resets."""
    __tablename__ = "check_in_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    trigger_config_id = Column(String(36), ForeignKey("trigger_configurations.id", ondelete="CASCADE"), nullable=False)
    check_in_method = Column(String(64), default="manual_dashboard", nullable=False)
    note = Column(String(255), default="", nullable=False)
    checked_in_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ReleaseRequest(Base):
    """14. Release Requests tracking the multi-stage controlled release workflow."""
    __tablename__ = "release_requests"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    beneficiary_id = Column(String(36), ForeignKey("beneficiaries.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_id = Column(String(36), ForeignKey("digital_assets.id", ondelete="CASCADE"), nullable=False, index=True)
    policy_id = Column(String(36), ForeignKey("access_policies.id", ondelete="CASCADE"), nullable=False)
    status = Column(String(48), default="Locked", nullable=False, index=True)
    # Statuses: Locked, Trigger Pending, Verification Pending, Trustee Approval Pending, Approved, Released, Rejected, Cancelled
    trigger_satisfied = Column(Boolean, default=False, nullable=False)
    verification_satisfied = Column(Boolean, default=False, nullable=False)
    required_approvals_k = Column(Integer, default=2, nullable=False)
    received_approvals_count = Column(Integer, default=0, nullable=False)
    reason = Column(Text, default="", nullable=False)
    released_at = Column(DateTime(timezone=True), nullable=True)
    access_expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class VerificationRecord(Base):
    """12. Verification Records for multi-stage release validation."""
    __tablename__ = "verification_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    release_request_id = Column(String(36), ForeignKey("release_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    verified_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    verification_method = Column(String(64), default="identity_and_event_check", nullable=False)
    evidence_summary = Column(Text, default="", nullable=False)
    status = Column(String(32), default="Pending", nullable=False)  # Pending, Verified, Failed
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class TrusteeApproval(Base):
    """13. Trustee Approvals recording individual trustee decisions & share contributions."""
    __tablename__ = "trustee_approvals"
    __table_args__ = (
        UniqueConstraint("release_request_id", "trustee_id", name="uq_approval_request_trustee"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    release_request_id = Column(String(36), ForeignKey("release_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    trustee_id = Column(String(36), ForeignKey("trustees.id", ondelete="CASCADE"), nullable=False, index=True)
    decision = Column(String(32), nullable=False)  # Approved, Rejected
    comment = Column(Text, default="", nullable=False)
    share_contributed = Column(Boolean, default=False, nullable=False)
    decided_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    """15. Notifications (in-app + optional SMTP dispatch status)."""
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(64), nullable=False)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    email_sent = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    """16. Hash-Chained Audit Logs for tamper-evident security monitoring."""
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_seq_created", "sequence_num", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    sequence_num = Column(Integer, unique=True, nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    actor_email = Column(String(255), nullable=False)
    action = Column(String(120), nullable=False, index=True)
    resource = Column(String(160), nullable=False)
    status = Column(String(32), nullable=False)  # Success, Failed, Denied
    event_reference = Column(String(64), nullable=False)
    details = Column(Text, default="", nullable=False)
    previous_hash = Column(String(64), nullable=False)
    entry_hash = Column(String(64), unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Invitation(Base):
    """17. Secure single-use hashed invitations for Beneficiaries and Trustees."""
    __tablename__ = "invitations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(32), nullable=False)  # Beneficiary, Trustee
    beneficiary_id = Column(String(36), ForeignKey("beneficiaries.id", ondelete="CASCADE"), nullable=True, index=True)
    trustee_id = Column(String(36), ForeignKey("trustees.id", ondelete="CASCADE"), nullable=True, index=True)
    invited_name = Column(String(120), nullable=False)
    invited_email = Column(String(255), nullable=False, index=True)
    personal_message = Column(Text, default="", nullable=False)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    status = Column(String(32), default="Pending", nullable=False)  # Pending, Accepted, Expired, Revoked, Email delivery failed
    email_delivery_status = Column(String(32), default="Pending", nullable=False)  # Sent, Failed
    email_error = Column(String(255), nullable=True)
    otp_hash = Column(String(128), nullable=True)
    otp_expires_at = Column(DateTime(timezone=True), nullable=True)
    email_verified = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    accepted_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
