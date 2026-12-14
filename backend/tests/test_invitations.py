import re
from datetime import datetime, timedelta, timezone

from app.models.models import Invitation
from tests.test_auth_rbac import register_and_login


def _extract_token(text_body: str) -> str:
    m = re.search(r"token=([A-Za-z0-9_\-]+)", text_body)
    assert m, f"Token not found in email body: {text_body}"
    return m.group(1)


def _extract_otp(text_body: str) -> str:
    m = re.search(r"\b([0-9]{6})\b", text_body)
    assert m, f"OTP not found in email body: {text_body}"
    return m.group(1)


def test_beneficiary_and_trustee_invitations_email_otp_and_account_linking(client, db_session, monkeypatch):
    sent_emails = []

    def fake_send(to_email, subject, text_body, html_body=None):
        sent_emails.append({"to": to_email, "subject": subject, "text": text_body, "html": html_body})
        return True, "Sent"

    monkeypatch.setattr("app.api.invitations.send_email_with_status", fake_send)

    owner = register_and_login(client, "Owner Inv", "ownerinv@example.com", "StrongPass123!", "Owner")
    oh = {"Authorization": f"Bearer {owner['access_token']}"}

    # Upload an asset (not assigned to anyone yet)
    up = client.post(
        "/api/vault/upload",
        files={"file": ("will.txt", b"Private Will", "text/plain")},
        data={"name": "Private Will", "category": "Legal Documents"},
        headers=oh,
    )
    assert up.status_code == 201
    asset_id = up.json()["id"]

    # 1 & 3. Successful Beneficiary invitation + email delivery
    ben_res = client.post(
        "/api/beneficiaries",
        json={
            "full_name": "Priya Ben",
            "email": "priya@example.com",
            "relationship_label": "Spouse",
            "personal_message": "Please keep this safe.",
            "assigned_asset_ids": [asset_id],
        },
        headers=oh,
    )
    assert ben_res.status_code == 201, ben_res.text
    assert ben_res.json()["invitation_status"] == "Pending"
    assert ben_res.json()["email_delivery_status"] == "Sent"
    assert "token" not in ben_res.text

    assert len(sent_emails) == 1
    ben_email = sent_emails[0]
    assert ben_email["to"] == "priya@example.com"
    assert ben_email["subject"] == "You have been invited to LEGACYGUARD"
    assert "Please keep this safe." in ben_email["text"]
    ben_token = _extract_token(ben_email["text"])

    # Stored token in DB is hashed, not plaintext
    inv_row = db_session.query(Invitation).filter(Invitation.invited_email == "priya@example.com").first()
    assert inv_row.token_hash != ben_token

    # 13. Cannot accept before email ownership OTP verification
    assert client.post("/api/invitations/accept", json={"token": ben_token, "password": "BenPass123!"}).status_code == 400

    # Validate token, request OTP, confirm OTP, accept invitation -> creates & links Beneficiary account
    val = client.get(f"/api/invitations/validate/{ben_token}")
    assert val.status_code == 200
    assert val.json()["invited_email"] == "priya@example.com"

    assert client.post("/api/invitations/verify-email/request", json={"token": ben_token}).status_code == 200
    otp = _extract_otp(sent_emails[-1]["text"])
    assert client.post("/api/invitations/verify-email/confirm", json={"token": ben_token, "otp": otp}).status_code == 200

    acc = client.post("/api/invitations/accept", json={"token": ben_token, "password": "BenPass123!"},)
    assert acc.status_code == 200, acc.text
    assert acc.json()["user"]["role"] == "Beneficiary"
    bh = {"Authorization": f"Bearer {acc.json()['access_token']}"}

    # Beneficiary sees assigned asset as Locked (not released upon invitation acceptance!)
    assigned = client.get("/api/beneficiaries/portal/assigned", headers=bh).json()
    assert len(assigned) == 1
    assert assigned[0]["release_status"] == "Locked"

    # 7. Reused invitation token must fail
    assert client.get(f"/api/invitations/validate/{ben_token}").status_code == 400
    assert client.post("/api/invitations/accept", json={"token": ben_token, "password": "BenPass123!"}).status_code == 400

    # 2. Successful Trustee invitation + OTP + acceptance
    tr_res = client.post(
        "/api/trustees",
        json={"full_name": "Vikram Trustee", "email": "vikram@example.com", "responsibility": "Custodian"},
        headers=oh,
    )
    assert tr_res.status_code == 201
    tr_token = _extract_token(sent_emails[-1]["text"])
    assert client.post("/api/invitations/verify-email/request", json={"token": tr_token}).status_code == 200
    tr_otp = _extract_otp(sent_emails[-1]["text"])
    assert client.post("/api/invitations/verify-email/confirm", json={"token": tr_token, "otp": tr_otp}).status_code == 200
    tr_acc = client.post("/api/invitations/accept", json={"token": tr_token, "password": "TrusteePass123!"})
    assert tr_acc.status_code == 200
    assert tr_acc.json()["user"]["role"] == "Trustee"


def test_invitation_security_and_failure_cases(client, db_session, monkeypatch):
    owner_a = register_and_login(client, "Owner A", "ownera_inv@example.com", "StrongPass123!", "Owner")
    owner_b = register_and_login(client, "Owner B", "ownerb_inv@example.com", "StrongPass123!", "Owner")
    ah = {"Authorization": f"Bearer {owner_a['access_token']}"}
    bh = {"Authorization": f"Bearer {owner_b['access_token']}"}

    # 4. Invalid email address rejected
    assert client.post("/api/beneficiaries", json={"full_name": "Bad", "email": "not-an-email"}, headers=ah).status_code == 422

    # 5. Incorrect invitation token rejected
    assert client.get("/api/invitations/validate/nonexistent-token-12345").status_code == 404

    # 11. Email delivery failure (SMTP disabled/failing) -> honest status "Email delivery failed"
    monkeypatch.setattr(
        "app.api.invitations.send_email_with_status",
        lambda *args, **kwargs: (False, "SMTP email delivery is not enabled (SMTP_ENABLED=false in backend/.env)."),
    )
    fail_res = client.post(
        "/api/beneficiaries",
        json={"full_name": "Fail Ben", "email": "failben@example.com"},
        headers=ah,
    )
    assert fail_res.status_code == 201
    assert fail_res.json()["invitation_status"] == "Email delivery failed"
    assert fail_res.json()["email_delivery_status"] == "Failed"
    inv_id = fail_res.json()["invitation_id"]

    # 9. Duplicate active invitation rejected
    assert client.post("/api/beneficiaries", json={"full_name": "Fail Ben", "email": "failben@example.com"}, headers=ah).status_code == 400

    # 10. Wrong-owner invitation access rejected
    assert client.post(f"/api/invitations/{inv_id}/resend", headers=bh).status_code == 404
    assert client.post(f"/api/invitations/{inv_id}/revoke", headers=bh).status_code == 404

    # Resend with working SMTP -> Pending
    captured = []
    monkeypatch.setattr(
        "app.api.invitations.send_email_with_status",
        lambda to_email, subject, text_body, html_body=None: captured.append(text_body) or (True, "Sent"),
    )
    resend = client.post(f"/api/invitations/{inv_id}/resend", headers=ah)
    assert resend.status_code == 200
    assert resend.json()["status"] == "Pending"
    tok = _extract_token(captured[-1])

    # 6. Expired invitation rejected
    inv_row = db_session.query(Invitation).filter(Invitation.id == inv_id).first()
    inv_row.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()
    assert client.get(f"/api/invitations/validate/{tok}").status_code == 400

    # 8. Revoked invitation rejected
    inv_row.expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    inv_row.status = "Pending"
    db_session.commit()
    assert client.post(f"/api/invitations/{inv_id}/revoke", headers=ah).status_code == 200
    assert client.get(f"/api/invitations/validate/{tok}").status_code == 400
