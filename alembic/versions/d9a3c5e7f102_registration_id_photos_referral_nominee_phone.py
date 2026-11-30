"""registration: ID photos, referred-by, nominee phone

Revision ID: d9a3c5e7f102
Revises: c8f2a6d1b3e5
Create Date: 2026-11-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d9a3c5e7f102"
down_revision: Union[str, Sequence[str], None] = "c8f2a6d1b3e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # All nullable, so every existing row stays valid. The old national_id / passport_number columns are kept.
    op.add_column("users", sa.Column("id_front_image", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("id_back_image", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("referred_by", sa.String(length=150), nullable=True))
    op.add_column("user_bank_details", sa.Column("nominee_phone", sa.String(length=30), nullable=True))


def downgrade() -> None:
    op.drop_column("user_bank_details", "nominee_phone")
    op.drop_column("users", "referred_by")
    op.drop_column("users", "id_back_image")
    op.drop_column("users", "id_front_image")
