"""
Controlled Release Engine implementing:
Release(b) = T AND V AND (|A| >= k) AND (t_now >= t_b) AND (scope is within P_b)
"""

from datetime import datetime, timezone
from typing import Dict

from app.models.models import AccessPolicy, ReleaseRequest, TriggerConfiguration


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def evaluate_release_conditions(
    release_req: ReleaseRequest,
    policy: AccessPolicy,
    trigger_cfg: TriggerConfiguration | None,
    requested_scope: str = "read_download",
) -> Dict:
    now = datetime.now(timezone.utc)

    # 1. T: Trigger condition is active
    t_ok = bool(release_req.trigger_satisfied) or (trigger_cfg is not None and trigger_cfg.status == "Triggered")

    # 2. V: Required verification is successful
    v_ok = bool(release_req.verification_satisfied)

    # 3. |A| >= k: Minimum trustee approvals received
    approvals_ok = release_req.received_approvals_count >= release_req.required_approvals_k

    # 4. t_now >= t_b: Configured release time reached (and not expired)
    release_at = _ensure_utc(policy.release_at)
    expires_at = _ensure_utc(policy.expires_at)
    time_ok = (release_at is None or now >= release_at) and (expires_at is None or now <= expires_at)

    # 5. scope is within P_b
    scope_ok = bool(policy.is_active)
    if policy.permission_scope == "read_only" and requested_scope == "download":
        scope_ok = False

    can_release = t_ok and v_ok and approvals_ok and time_ok and scope_ok

    return {
        "T_trigger_active": t_ok,
        "V_verified": v_ok,
        "A_ge_k_trustees": approvals_ok,
        "t_now_ge_t_b": time_ok,
        "scope_within_P_b": scope_ok,
        "can_release": can_release,
    }
