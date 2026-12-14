from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(default="Owner", pattern="^(Owner|Beneficiary|Trustee)$")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class UserOut(BaseModel):
    id: str
    full_name: str
    email: str
    role: str
    status: str
    is_verified: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Vault ---
class AssetUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    category: Optional[str] = None
    description: Optional[str] = None


class AssetOut(BaseModel):
    id: str
    name: str
    original_filename: str
    category: str
    description: str
    file_type: str
    file_size_bytes: int
    encryption_status: str
    cipher_algorithm: str
    kdf_algorithm: str
    shamir_threshold_k: int
    shamir_total_n: int
    access_policy_summary: str
    created_at: datetime


# --- Beneficiaries ---
class BeneficiaryCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    relationship_label: str = Field(default="Family", max_length=80)
    personal_message: str = Field(default="", max_length=500)
    assigned_asset_ids: List[str] = Field(default_factory=list)
    permission_scope: str = Field(default="read_download", pattern="^(read_only|read_download)$")


class BeneficiaryOut(BaseModel):
    id: str
    owner_id: str
    user_id: Optional[str] = None
    full_name: str
    email: str
    relationship_label: str
    invitation_status: str
    is_verified: bool
    created_at: datetime
    invitation_id: Optional[str] = None
    email_delivery_status: Optional[str] = None
    email_error: Optional[str] = None
    expires_at: Optional[datetime] = None


# --- Trustees ---
class TrusteeCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    responsibility: str = Field(default="Key Custodian", max_length=120)
    personal_message: str = Field(default="", max_length=500)


class TrusteeOut(BaseModel):
    id: str
    owner_id: str
    user_id: Optional[str] = None
    full_name: str
    email: str
    responsibility: str
    invitation_status: str
    is_verified: bool
    share_index: Optional[int] = None
    created_at: datetime
    invitation_id: Optional[str] = None
    email_delivery_status: Optional[str] = None
    email_error: Optional[str] = None
    expires_at: Optional[datetime] = None


# --- Invitations ---
class InvitationTokenRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)


class InvitationOtpConfirmRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    otp: str = Field(min_length=6, max_length=6, pattern="^[0-9]{6}$")


class InvitationAcceptRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    password: str = Field(min_length=8, max_length=128)
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)


# --- Access Policies ---
class AccessPolicyCreate(BaseModel):
    asset_id: str
    beneficiary_id: str
    permission_scope: str = Field(default="read_download", pattern="^(read_only|read_download)$")
    release_at: Optional[datetime] = None
    access_duration_days: int = Field(default=30, ge=1, le=3650)


class AccessPolicyUpdate(BaseModel):
    permission_scope: Optional[str] = Field(default=None, pattern="^(read_only|read_download)$")
    release_at: Optional[datetime] = None
    access_duration_days: Optional[int] = Field(default=None, ge=1, le=3650)
    is_active: Optional[bool] = None


class AccessPolicyOut(BaseModel):
    id: str
    asset_id: str
    asset_name: str
    beneficiary_id: str
    beneficiary_name: str
    beneficiary_email: str
    permission_scope: str
    release_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    access_duration_days: int
    is_active: bool
    created_at: datetime


# --- Triggers & Check-In ---
class TriggerUpdate(BaseModel):
    trigger_type: str = Field(pattern="^(inactivity|scheduled|verified_event)$")
    inactivity_days: int = Field(default=30, ge=1, le=3650)
    reminder_interval_days: int = Field(default=7, ge=1, le=365)
    scheduled_release_at: Optional[datetime] = None
    required_trustee_k: int = Field(default=2, ge=1, le=20)


class CheckInRequest(BaseModel):
    note: str = Field(default="Owner confirmed active status", max_length=255)


# --- Release Requests ---
class ReleaseRequestCreate(BaseModel):
    asset_id: str
    reason: str = Field(default="Configured legacy release condition met", max_length=1000)


class VerificationSubmit(BaseModel):
    verification_method: str = Field(default="identity_and_event_check", max_length=64)
    evidence_summary: str = Field(min_length=5, max_length=1000)
    approved: bool = True


class TrusteeDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(Approved|Rejected)$")
    comment: str = Field(default="", max_length=500)


# --- Admin ---
class AdminUserStatusUpdate(BaseModel):
    status: str = Field(pattern="^(Active|Suspended)$")
