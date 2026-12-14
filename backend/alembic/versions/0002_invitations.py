"""Add invitations table

Revision ID: 0002_invitations
Revises: 0001_initial_schema
Create Date: 2026-12-14
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_invitations"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    from app.models.models import Invitation
    Invitation.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    from app.models.models import Invitation
    Invitation.__table__.drop(bind=bind, checkfirst=True)
