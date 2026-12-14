"""Initial LegacyGuard PostgreSQL schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-14
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Metadata-driven table creation for initial schema
    bind = op.get_bind()
    from app.core.database import Base
    from app.models import models  # noqa: F401
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    from app.core.database import Base
    from app.models import models  # noqa: F401
    Base.metadata.drop_all(bind=bind)
