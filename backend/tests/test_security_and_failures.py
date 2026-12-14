from datetime import datetime, timedelta, timezone

from app.core.security import hash_password
from app.models.models import AuditLog, Beneficiary, Trustee, User, UserRole
from tests.test_auth_rbac import register_and_login


def test_cross_owner_and_unassigned_beneficiary_isolation(client):
    owner_a = register_and_login(client, "Owner A", "ownera@example.com", "Pass12345!", "Owner")
    owner_b = register_and_login(client, "Owner B", "ownerb@example.com", "Pass12345!", "Owner")
    ben_unassigned = register_and_login(client, "Ben X", "benx@example.com", "Pass12345!", "Beneficiary")

    ah = {"Authorization": f"Bearer {owner_a['access_token']}"}
    bh = {"Authorization": f"Bearer {owner_b['access_token']}"}
    bxh = {"Authorization": f"Bearer {ben_unassigned['access_token']}"}

    up = client.post(
        "/api/vault/upload",
        files={"file": ("secret.txt", b"Top Secret", "text/plain")},
        data={"name": "Owner A Secret", "category": "Legal Documents"},
        headers=ah,
    )
    assert up.status_code == 201
    asset_id = up.json()["id"]

    # Owner B cannot access, update, download, or delete Owner A's asset
    assert client.get(f"/api/vault/{asset_id}", headers=bh).status_code == 404
    assert client.put(f"/api/vault/{asset_id}", json={"name": "Hijacked"}, headers=bh).status_code == 404
    assert client.get(f"/api/vault/{asset_id}/download", headers=bh).status_code == 404
    assert client.delete(f"/api/vault/{asset_id}", headers=bh).status_code == 404

    # Unassigned beneficiary cannot request release for Owner A's asset
    assert client.post("/api/releases", json={"asset_id": asset_id, "reason": "Unauthorized"}, headers=bxh).status_code == 403

    # API response must never expose secret key material
    asset_json = up.json()
    assert "wrapped_dek_b64" not in asset_json
    assert "kdf_salt_b64" not in asset_json


def test_revoked_beneficiary_future_release_time_and_trigger_cancel(client, db_session):
    owner = register_and_login(client, "Owner R", "ownerr@example.com", "Pass12345!", "Owner")
    ben = register_and_login(client, "Ben R", "benr@example.com", "Pass12345!", "Beneficiary")
    t1 = register_and_login(client, "Trustee R1", "tr1@example.com", "Pass12345!", "Trustee")

    oh = {"Authorization": f"Bearer {owner['access_token']}"}
    bh = {"Authorization": f"Bearer {ben['access_token']}"}
    t1h = {"Authorization": f"Bearer {t1['access_token']}"}

    tr_res = client.post("/api/trustees", json={"full_name": "Trustee R1", "email": "tr1@example.com"}, headers=oh)
    tr_row = db_session.query(Trustee).filter(Trustee.id == tr_res.json()["id"]).first()
    tr_row.user_id = t1["user"]["id"]
    tr_row.is_verified = True
    tr_row.invitation_status = "Accepted"

    ben_res = client.post("/api/beneficiaries", json={"full_name": "Ben R", "email": "benr@example.com"}, headers=oh)
    ben_id = ben_res.json()["id"]
    ben_row = db_session.query(Beneficiary).filter(Beneficiary.id == ben_id).first()
    ben_row.user_id = ben["user"]["id"]
    ben_row.is_verified = True
    ben_row.invitation_status = "Accepted"
    db_session.commit()

    up = client.post(
        "/api/vault/upload",
        files={"file": ("doc.txt", b"Future Doc", "text/plain")},
        data={"name": "Future Doc", "category": "Financial Records", "shamir_threshold_k": "1"},
        headers=oh,
    )
    asset_id = up.json()["id"]

    # Policy with release_at in the future (+10 days)
    future_dt = (datetime.now(timezone.utc) + timedelta(days=10)).isoformat()
    client.post(
        "/api/policies",
        json={"asset_id": asset_id, "beneficiary_id": ben_id, "release_at": future_dt, "access_duration_days": 30},
        headers=oh,
    )

    req = client.post("/api/releases", json={"asset_id": asset_id, "reason": "Early test"}, headers=bh)
    req_id = req.json()["id"]

    # Activate trigger, verify, approve
    client.post("/api/triggers/activate", headers=oh)
    client.post(
        f"/api/releases/{req_id}/verify",
        json={"evidence_summary": "Checked ID", "approved": True},
        headers=t1h,
    )
    client.post(f"/api/releases/{req_id}/trustee-decision", json={"decision": "Approved"}, headers=t1h)

    # Reconstruct must fail because t_now < t_b
    rel = client.post(f"/api/releases/{req_id}/reconstruct-and-release", headers=bh)
    assert rel.status_code == 400

    # Owner cancels trigger -> release request becomes Cancelled
    cancel = client.post("/api/triggers/cancel", headers=oh)
    assert cancel.status_code == 200
    reqs = client.get("/api/releases", headers=oh).json()
    assert reqs[0]["status"] == "Cancelled"

    # Revoke beneficiary -> cannot create new release requests
    client.post(f"/api/beneficiaries/{ben_id}/revoke", headers=oh)
    assert client.post("/api/releases", json={"asset_id": asset_id, "reason": "After revoke"}, headers=bh).status_code == 403


def test_audit_log_tamper_detection_and_suspended_user_and_password_reset(client, db_session):
    user_auth = register_and_login(client, "Reset User", "resetuser@example.com", "Pass12345!", "Owner")
    uh = {"Authorization": f"Bearer {user_auth['access_token']}"}

    # Verify intact chain first
    v1 = client.get("/api/audit/verify", headers=uh)
    assert v1.status_code == 200
    assert v1.json()["valid"] is True

    # Password reset flow
    fp = client.post("/api/auth/forgot-password", json={"email": "resetuser@example.com"})
    assert fp.status_code == 200
    token = fp.json()["reset_token_preview"]
    assert token is not None

    assert client.post("/api/auth/reset-password", json={"token": "bad-token", "new_password": "NewPass123!"}).status_code == 400
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "NewPass123!"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "resetuser@example.com", "password": "NewPass123!"}).status_code == 200

    # Seed Admin and suspend user
    admin_role = db_session.query(UserRole).filter(UserRole.name == "Admin").first()
    admin_user = User(
        full_name="Admin Sec",
        email="adminsec@example.com",
        password_hash=hash_password("AdminPass123!"),
        role_id=admin_role.id,
        status="Active",
        is_verified=True,
    )
    db_session.add(admin_user)
    db_session.commit()

    admin_tok = client.post("/api/auth/login", json={"email": "adminsec@example.com", "password": "AdminPass123!"}).json()["access_token"]
    ah = {"Authorization": f"Bearer {admin_tok}"}

    # Admin cannot access Owner vault
    assert client.get("/api/vault", headers=ah).status_code == 403

    # Admin suspends Reset User
    target_id = user_auth["user"]["id"]
    assert client.put(f"/api/admin/users/{target_id}/status", json={"status": "Suspended"}, headers=ah).status_code == 200
    assert client.post("/api/auth/login", json={"email": "resetuser@example.com", "password": "NewPass123!"}).status_code == 403

    # Simulate tampering in audit_logs table -> verify_chain detects it
    first_log = db_session.query(AuditLog).order_by(AuditLog.sequence_num.asc()).first()
    first_log.details = "TAMPERED_DETAILS"
    db_session.commit()

    v2 = client.get("/api/audit/verify", headers=ah)
    assert v2.status_code == 200
    assert v2.json()["valid"] is False
    assert v2.json()["broken_sequence"] == first_log.sequence_num
