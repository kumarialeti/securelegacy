# LEGACYGUARD — Secure Digital Legacy Planning & Controlled Future Access Management System

> **"Your Digital Legacy. Securely Preserved."**  
> Core Principle: *Secure today. Protected for tomorrow.*

LEGACYGUARD is an enterprise-grade digital legacy and controlled future access platform built with **React + Vite + Tailwind CSS**, **FastAPI**, **PostgreSQL**, **Argon2id**, **AES-256-GCM**, and **Shamir Secret Sharing (GF(256)) with Lagrange Reconstruction**.

---

## 1. Architecture Overview

- **Frontend (`frontend/`)**: React 18, Vite, Tailwind CSS, React Router v6, Axios, Lucide React icons.
- **Backend (`backend/`)**: FastAPI, SQLAlchemy 2.x, Alembic migrations, Pydantic v2, Argon2id (`argon2-cffi`), AES-256-GCM (`cryptography`), PyJWT.
- **Database**: PostgreSQL 16+ (16 relational tables covering Users, User Roles, Beneficiaries, Trustees, Digital Assets, Encrypted File Metadata, Encryption Key Metadata, Trustee Key Shares, Access Policies, Trigger Configurations, Check-In Records, Verification Records, Trustee Approvals, Release Requests, Notifications, and Hash-Chained Audit Logs).

### Cryptographic & Release Security Model
1. **Authentication & Key Derivation**: Passwords are hashed with **Argon2id**. Key-encryption keys (KEKs) and per-trustee share-wrapping keys are derived via Argon2id with unique 128-bit salts.
2. **Authenticated File Encryption**: Every uploaded document is encrypted with a fresh 256-bit Data Encryption Key (DEK) using **AES-256-GCM** and a unique 96-bit nonce (`os.urandom(12)`), bound to the asset ID via AAD. Plaintext DEKs are never stored.
3. **Threshold Key Splitting**: The DEK is split into $n$ shares with threshold $k$ using **Shamir Secret Sharing over GF(256)**. Each share is encrypted for its assigned trustee. No single trustee can reconstruct the key.
4. **Controlled Release Gate**:
   $$\text{Release}(b) = T \land V \land (|A| \ge k) \land (t_{\text{now}} \ge t_b) \land (\text{scope} \in P_b)$$
   Inactivity alone never releases documents; it only initiates reminders, verification, and trustee quorum approval.
5. **Hash-Chained Audit Logs**: Every security-sensitive event is linked via SHA-256 (`previous_hash` → `entry_hash`) and verifiable via `GET /api/audit/verify`.

### Honest Security & Environment Notes
- Trustee share wrapping keys and owner KEKs are derived using server-side `SECRET_KEY` + Argon2id so the server can coordinate threshold reconstruction after quorum approval. For zero-knowledge client-side custody, key wrapping would be moved to client-side WebCrypto/hardware keys.
- In-app notifications are always persisted; SMTP email delivery is active only when `SMTP_ENABLED=true` and valid SMTP credentials are provided in `.env`.
- Password reset token preview is only returned in API responses when `APP_ENV=development`.

---

## 2. Prerequisites & Neon Cloud PostgreSQL Setup

1. **Install Prerequisites**:
   - Python 3.11+ and `uv` (or `pip`)
   - Node.js 20+ and `npm`
   - A [Neon](https://neon.tech) Cloud PostgreSQL project

2. **Configure `backend/.env` (Credentials Stay Backend-Only)**:
   Copy `backend/.env.example` to `backend/.env`:
   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```
   Set your Neon PostgreSQL connection string (`sslmode=require`) and a strong `SECRET_KEY` inside `backend/.env`:
   ```env
   APP_ENV=development
   SECRET_KEY=<64-char-random-hex-string>
   DATABASE_URL=postgresql://neondb_owner:YOUR_PASSWORD@ep-your-project.region.aws.neon.tech/neondb?sslmode=require
   VAULT_STORAGE_DIR=./vault_storage
   CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
   ```
   *(Never commit `backend/.env` or expose `DATABASE_URL` in frontend code.)*

---

## 3. Running Locally

### Backend (FastAPI + Alembic)
```powershell
cd backend
uv sync --extra dev

# Apply PostgreSQL schema migrations:
.venv\Scripts\alembic.exe upgrade head

# Start FastAPI server:
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
API docs: `http://127.0.0.1:8000/docs` | Health check: `http://127.0.0.1:8000/api/health`

### Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## 4. Running Automated Tests

```powershell
cd backend
.venv\Scripts\pytest.exe -v
```

Test suites:
- `tests/test_crypto.py`: Argon2id KDF determinism & salt sensitivity, AES-256-GCM unique nonces & AAD tampering detection, Shamir SSS & Lagrange reconstruction.
- `tests/test_auth_rbac.py`: Registration, login, and strict RBAC isolation across Owner, Beneficiary, Trustee, and Admin roles.
- `tests/test_vault_and_release.py`: End-to-end encrypted upload, owner decryption, access policy assignment, beneficiary release request, check-in & trigger activation, verification, 2-of-3 trustee approval, Lagrange key reconstruction, controlled download, and SHA-256 audit hash-chain verification.
- `tests/test_security_and_failures.py`: Cross-owner isolation, unassigned/revoked beneficiary denial, future `release_at` enforcement, trigger cancellation, suspended user login block, password reset flow, and audit log tamper detection.
