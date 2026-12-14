"""Add ciphertext_blob BYTEA column to encrypted_file_metadata

Revision ID: 0003_encrypted_ciphertext_blob
Revises: 0002_invitations
Create Date: 2026-12-14
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_encrypted_ciphertext_blob"
down_revision = "0002_invitations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = [c["name"] for c in inspector.get_columns("encrypted_file_metadata")]
    if "ciphertext_blob" not in cols:
        op.add_column("encrypted_file_metadata", sa.Column("ciphertext_blob", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = [c["name"] for c in inspector.get_columns("encrypted_file_metadata")]
    if "ciphertext_blob" in cols:
        op.drop_column("encrypted_file_metadata", "ciphertext_blob")
