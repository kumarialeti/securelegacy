from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin,
    audit,
    auth,
    beneficiaries,
    invitations,
    notifications,
    policies,
    releases,
    triggers,
    trustees,
    vault,
)
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.models.models import UserRole

settings = get_settings()

DEFAULT_ROLES = [
    ("Owner", "Digital legacy vault owner"),
    ("Beneficiary", "Designated recipient of authorized digital assets"),
    ("Trustee", "Trusted key custodian for Shamir threshold approval"),
    ("Admin", "Platform administrator without private key or file access"),
]


def seed_roles() -> None:
    db = SessionLocal()
    try:
        for name, desc in DEFAULT_ROLES:
            exists = db.query(UserRole).filter(UserRole.name == name).first()
            if not exists:
                db.add(UserRole(name=name, description=desc))
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_roles()
    yield


app = FastAPI(
    title="LEGACYGUARD API",
    description="Secure Digital Legacy Planning & Controlled Future Access Management System",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(vault.router)
app.include_router(beneficiaries.router)
app.include_router(trustees.router)
app.include_router(invitations.router)
app.include_router(policies.router)
app.include_router(triggers.router)
app.include_router(releases.router)
app.include_router(audit.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "LegacyGuard API", "version": "1.0.0"}
