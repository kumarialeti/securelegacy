from app.models.models import Beneficiary, Trustee
from tests.test_auth_rbac import register_and_login


def test_full_end_to_end_vault_trigger_verification_trustee_release_and_audit(client, db_session):
    # 1. Register Owner, 1 Beneficiary, and 3 Trustees
    owner = register_and_login(client, "Owner One", "owner@example.com", "Pass12345!", "Owner")
    ben = register_and_login(client, "Ben One", "ben@example.com", "Pass12345!", "Beneficiary")
    t1 = register_and_login(client, "Trustee One", "t1@example.com", "Pass12345!", "Trustee")
    t2 = register_and_login(client, "Trustee Two", "t2@example.com", "Pass12345!", "Trustee")
    t3 = register_and_login(client, "Trustee Three", "t3@example.com", "Pass12345!", "Trustee")

    oh = {"Authorization": f"Bearer {owner['access_token']}"}
    bh = {"Authorization": f"Bearer {ben['access_token']}"}
    t1h = {"Authorization": f"Bearer {t1['access_token']}"}
    t2h = {"Authorization": f"Bearer {t2['access_token']}"}

    # 2. Owner adds 3 Trustees & 1 Beneficiary and links verified accounts
    for name, email, usr in [
        ("Trustee One", "t1@example.com", t1),
        ("Trustee Two", "t2@example.com", t2),
        ("Trustee Three", "t3@example.com", t3),
    ]:
        res = client.post("/api/trustees", json={"full_name": name, "email": email, "responsibility": "Custodian"}, headers=oh)
        assert res.status_code == 201, res.text
        tr_row = db_session.query(Trustee).filter(Trustee.id == res.json()["id"]).first()
        tr_row.user_id = usr["user"]["id"]
        tr_row.is_verified = True
        tr_row.invitation_status = "Accepted"

    ben_res = client.post(
        "/api/beneficiaries",
        json={"full_name": "Ben One", "email": "ben@example.com", "relationship_label": "Spouse"},
        headers=oh,
    )
    assert ben_res.status_code == 201
    ben_id = ben_res.json()["id"]
    ben_row = db_session.query(Beneficiary).filter(Beneficiary.id == ben_id).first()
    ben_row.user_id = ben["user"]["id"]
    ben_row.is_verified = True
    ben_row.invitation_status = "Accepted"
    db_session.commit()

    # 3. Owner uploads & encrypts a document (Shamir 2-of-3)
    secret_content = b"Last Will and Testament - Confidential Legal Document"
    up = client.post(
        "/api/vault/upload",
        files={"file": ("will.txt", secret_content, "text/plain")},
        data={"name": "Family Will", "category": "Legal Documents", "description": "Primary will", "shamir_threshold_k": "2"},
        headers=oh,
    )
    assert up.status_code == 201, up.text
    asset_id = up.json()["id"]
    assert up.json()["shamir_threshold_k"] == 2
    assert up.json()["shamir_total_n"] == 3

    # Owner can download and decrypt their own file
    dl_owner = client.get(f"/api/vault/{asset_id}/download", headers=oh)
    assert dl_owner.status_code == 200
    assert dl_owner.content == secret_content

    # 4. Owner creates an Access Policy for Beneficiary
    pol = client.post(
        "/api/policies",
        json={"asset_id": asset_id, "beneficiary_id": ben_id, "permission_scope": "read_download", "access_duration_days": 30},
        headers=oh,
    )
    assert pol.status_code == 201

    # 5. Beneficiary creates a Release Request (Trigger not active yet -> Trigger Pending)
    req = client.post("/api/releases", json={"asset_id": asset_id, "reason": "Scheduled family transfer"}, headers=bh)
    assert req.status_code == 201
    req_id = req.json()["id"]
    assert req.json()["status"] == "Trigger Pending"

    # Beneficiary cannot download before release
    assert client.get(f"/api/releases/{req_id}/download", headers=bh).status_code == 403

    # 6. Owner check-in works; then Trigger is activated
    assert client.post("/api/triggers/check-in", json={"note": "Active check-in"}, headers=oh).status_code == 200
    assert client.post("/api/triggers/activate", headers=oh).status_code == 200

    # 7. Verification step
    ver = client.post(
        f"/api/releases/{req_id}/verify",
        json={"verification_method": "identity_and_event_check", "evidence_summary": "Verified legal certificate #9921", "approved": True},
        headers=t1h,
    )
    assert ver.status_code == 200
    assert ver.json()["status"] == "Trustee Approval Pending"

    # 8. Trustee 1 approves (1 of 2 -> still pending)
    d1 = client.post(f"/api/releases/{req_id}/trustee-decision", json={"decision": "Approved", "comment": "Approved T1"}, headers=t1h)
    assert d1.status_code == 200
    assert d1.json()["received_approvals_count"] == 1
    assert d1.json()["status"] == "Trustee Approval Pending"

    # Reconstruct must fail before quorum k=2
    assert client.post(f"/api/releases/{req_id}/reconstruct-and-release", headers=bh).status_code == 400

    # 9. Trustee 2 approves (2 of 2 -> Approved)
    d2 = client.post(f"/api/releases/{req_id}/trustee-decision", json={"decision": "Approved", "comment": "Approved T2"}, headers=t2h)
    assert d2.status_code == 200
    assert d2.json()["status"] == "Approved"

    # 10. Lagrange Key Reconstruction & Controlled Release
    rel = client.post(f"/api/releases/{req_id}/reconstruct-and-release", headers=bh)
    assert rel.status_code == 200, rel.text
    assert rel.json()["status"] == "Released"

    # 11. Beneficiary downloads authorized decrypted asset
    dl_ben = client.get(f"/api/releases/{req_id}/download", headers=bh)
    assert dl_ben.status_code == 200
    assert dl_ben.content == secret_content

    # 12. Audit hash chain verification passes
    verify_chain = client.get("/api/audit/verify", headers=oh)
    assert verify_chain.status_code == 200
    assert verify_chain.json()["valid"] is True
    assert verify_chain.json()["total_entries"] >= 10
