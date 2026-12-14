from app.core.security import hash_password
from app.models.models import User, UserRole


def register_and_login(client, full_name, email, password, role="Owner"):
    reg = client.post(
        "/api/auth/register",
        json={"full_name": full_name, "email": email, "password": password, "role": role},
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200, login.text
    return login.json()


def test_registration_login_and_rbac_isolation(client, db_session):
    owner_auth = register_and_login(client, "Alice Owner", "alice@test.com", "StrongPass123!", "Owner")
    ben_auth = register_and_login(client, "Bob Beneficiary", "bob@test.com", "StrongPass123!", "Beneficiary")
    tr_auth = register_and_login(client, "Carol Trustee", "carol@test.com", "StrongPass123!", "Trustee")

    # Beneficiary cannot access Owner vault listing or Admin overview
    ben_headers = {"Authorization": f"Bearer {ben_auth['access_token']}"}
    assert client.get("/api/vault", headers=ben_headers).status_code == 403
    assert client.get("/api/admin/overview", headers=ben_headers).status_code == 403

    # Trustee cannot upload to vault
    tr_headers = {"Authorization": f"Bearer {tr_auth['access_token']}"}
    assert client.get("/api/vault", headers=tr_headers).status_code == 403

    # Owner cannot access Admin endpoints
    owner_headers = {"Authorization": f"Bearer {owner_auth['access_token']}"}
    assert client.get("/api/admin/users", headers=owner_headers).status_code == 403

    # Seed Admin directly & verify Admin overview works
    admin_role = db_session.query(UserRole).filter(UserRole.name == "Admin").first()
    admin_user = User(
        full_name="Sys Admin",
        email="admin@test.com",
        password_hash=hash_password("AdminPass123!"),
        role_id=admin_role.id,
        status="Active",
        is_verified=True,
    )
    db_session.add(admin_user)
    db_session.commit()

    admin_login = client.post("/api/auth/login", json={"email": "admin@test.com", "password": "AdminPass123!"})
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    ov = client.get("/api/admin/overview", headers=admin_headers)
    assert ov.status_code == 200
    assert ov.json()["total_users"] == 4
