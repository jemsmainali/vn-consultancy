import enum
import uuid
from datetime import date, datetime

from sqlalchemy import String, Enum, Boolean, DateTime, Date, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base


class UserRole(str, enum.Enum):
    student = "student"
    principal = "principal"
    parent = "parent"
    other = "other"
    consultancy_staff = "consultancy_staff"
    agent = "agent"


# Every non-student account type that can be required to provide ID photos.
ROLES_REQUIRING_ID = frozenset(role for role in UserRole if role != UserRole.student)
ROLES_ALWAYS_REQUIRING_ID = {UserRole.other}


class User(Base):
    __tablename__ = "users"
    # One account per address whatever its letter case (migration b7e3f9a1c2d4).
    __table_args__ = (Index("uq_users_email_lower", text("lower(email)"), unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), nullable=False, default=UserRole.student)

    national_id: Mapped[str | None] = mapped_column(String(50), unique=True, nullable=True)

    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    citizenship: Mapped[str | None] = mapped_column(String(100), nullable=True)
    passport_number: Mapped[str | None] = mapped_column(String(50), nullable=True)

    target_course_level: Mapped[str | None] = mapped_column(String(50), nullable=True)
    target_field: Mapped[str | None] = mapped_column(String(255), nullable=True)
    target_country: Mapped[str | None] = mapped_column(String(100), nullable=True)

    parent_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    parent_phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    parent_email: Mapped[str | None] = mapped_column(String(255), nullable=True)

    profile_image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Citizenship / National ID card photos collected at sign-up (private storage, staff-only viewing).
    id_front_image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    id_back_image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    referred_by: Mapped[str | None] = mapped_column(String(150), nullable=True)

    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))

    # Tokens issued before this moment are refused (set on password reset and deactivation).
    sessions_valid_after: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    @property
    def has_id_photos(self) -> bool:
        return bool(self.id_front_image and self.id_back_image)

    @property
    def has_id_front(self) -> bool:
        return bool(self.id_front_image)

    @property
    def has_id_back(self) -> bool:
        return bool(self.id_back_image)

    @property
    def status(self) -> str:
        """"disabled" (deactivated or rejected), "unverified", "pending" (waiting for staff approval) or "active"."""
        if not self.is_active:
            return "disabled"
        if not self.is_verified:
            return "unverified"
        if not self.is_approved:
            return "pending"
        return "active"
