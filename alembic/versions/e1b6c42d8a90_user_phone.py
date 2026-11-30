"""Add an optional phone number to user profiles.

Revision ID: e1b6c42d8a90
Revises: d9a3c5e7f102
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e1b6c42d8a90"
down_revision: Union[str, Sequence[str], None] = "d9a3c5e7f102"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("phone", sa.String(length=32), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "phone")
