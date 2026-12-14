from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[2] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "LegacyGuard"
    APP_ENV: str = "development"
    SECRET_KEY: str = "dev-only-change-in-production-0f9e8d7c6b5a49382716152433425160"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Neon Cloud PostgreSQL connection string via backend/.env DATABASE_URL
    DATABASE_URL: str = "postgresql+psycopg://user:password@ep-example.region.aws.neon.tech/legacyguard?sslmode=require"

    STORAGE_BACKEND: str = "database"  # "database" (Neon BYTEA) or "local" (VAULT_STORAGE_DIR)
    VAULT_STORAGE_DIR: str = str(Path(__file__).resolve().parents[2] / "vault_storage")

    ARGON2_TIME_COST: int = 3
    ARGON2_MEMORY_COST: int = 65536
    ARGON2_PARALLELISM: int = 2

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    FRONTEND_URL: str = "http://localhost:5173"
    INVITATION_EXPIRE_HOURS: int = 24

    SMTP_ENABLED: bool = False
    SMTP_HOST: str = "smtp.example.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@legacyguard.local"
    SMTP_USE_TLS: bool = True

    @model_validator(mode="after")
    def validate_production_secrets(self):
        if self.APP_ENV.lower() == "production":
            if self.SECRET_KEY.startswith("dev-only-") or len(self.SECRET_KEY.strip()) < 32:
                raise ValueError(
                    "Invalid SECRET_KEY for production: set a strong random SECRET_KEY (>= 32 characters) in environment variables."
                )
        return self

    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://"):]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
