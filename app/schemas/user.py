import re
import uuid
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, ValidationInfo, field_validator, model_validator

from app.core.config import settings
from app.models.user import UserRole

NID_PATTERN = re.compile(r"^\d{10}$")
NOMINEE_PHONE_PATTERN = re.compile(r"^\+?\d{7,15}$")
NEPAL_PHONE_PATTERN = re.compile(r"^(?:9[78][0-9]{8}|\+9779[78][0-9]{8})$")
INTERNATIONAL_PHONE_PATTERN = re.compile(r"^\+[1-9][0-9]{6,14}$")
BANK_ACCOUNT_NUMBER_MIN_LENGTH = 8
BANK_ACCOUNT_NUMBER_MAX_LENGTH = 24
ROLES_REQUIRING_BANK_DETAILS = frozenset({UserRole.other})


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.student
    phone: Optional[str] = Field(default=None, max_length=32, validate_default=True)
    invite_code: Optional[str] = Field(default=None, max_length=100)  # accepted and ignored
    bank_account_name: Optional[str] = Field(default=None, validate_default=True)
    bank_name: Optional[str] = Field(default=None, validate_default=True)
    bank_account_number: Optional[str] = Field(default=None, validate_default=True)
    bank_nominee_name: Optional[str] = Field(default=None, validate_default=True)
    bank_nominee_phone: Optional[str] = Field(default=None, validate_default=True)
    referred_by: Optional[str] = Field(default=None, max_length=150)

    national_id: Optional[str] = Field(
        default=None,
        description="Optional 10-digit National ID Card number",
    )
    date_of_birth: date
    gender: str = Field(max_length=20)
    citizenship: str = Field(min_length=2, max_length=100)
    passport_number: Optional[str] = Field(default=None, max_length=50)

    # Limits match the database columns, so an oversized value is a 422, never a 500.
    target_course_level: Optional[str] = Field(default=None, max_length=50)
    target_field: Optional[str] = Field(default=None, max_length=255)
    target_country: Optional[str] = Field(default=None, max_length=100)

    parent_name: Optional[str] = Field(default=None, max_length=150)
    parent_phone: Optional[str] = Field(default=None, max_length=50)
    parent_email: Optional[EmailStr] = None

    terms_accepted: bool

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, v: str) -> str:
        # Stored lowercase; the database also enforces one account per address in any case.
        return v.strip().lower()

    @field_validator("phone", mode="before")
    @classmethod
    def validate_signup_phone(cls, value: str | None) -> str | None:
        return normalize_phone(value, required=settings.REQUIRE_PHONE_AT_SIGNUP)

    @field_validator("bank_account_name", "bank_nominee_name", mode="before")
    @classmethod
    def validate_bank_person_name(cls, value: str | None, info: ValidationInfo) -> str | None:
        if info.data.get("role", UserRole.student) not in ROLES_REQUIRING_BANK_DETAILS:
            return None
        label = "Account holder name" if info.field_name == "bank_account_name" else "Nominee name"
        if value is None or not str(value).strip():
            raise ValueError(f"{label} is required.")
        name = " ".join(str(value).split())
        if not 2 <= len(name) <= 100:
            raise ValueError(f"{label} must be 2 to 100 characters.")
        if not all(char.isalnum() or char in " .,'&-()" for char in name):
            raise ValueError("Use letters, numbers, spaces, periods, commas, apostrophes, ampersands, hyphens, and parentheses only.")
        return name

    @field_validator("bank_name", mode="before")
    @classmethod
    def validate_bank_name(cls, value: str | None, info: ValidationInfo) -> str | None:
        if info.data.get("role", UserRole.student) not in ROLES_REQUIRING_BANK_DETAILS:
            return None
        if value is None or not str(value).strip():
            raise ValueError("Bank name is required.")
        bank_name = str(value).strip()
        if not 2 <= len(bank_name) <= 100:
            raise ValueError("Bank name must be 2 to 100 characters.")
        if not all(char.isalnum() or char in " .&-()" for char in bank_name):
            raise ValueError("Use letters, numbers, spaces, periods, ampersands, hyphens, and parentheses only.")
        return bank_name

    @field_validator("bank_account_number", mode="before")
    @classmethod
    def validate_bank_account_number(cls, value: str | None, info: ValidationInfo) -> str | None:
        if info.data.get("role", UserRole.student) not in ROLES_REQUIRING_BANK_DETAILS:
            return None
        if value is None or not str(value).strip():
            raise ValueError("Bank account number is required.")
        number = re.sub(r"[ -]", "", str(value))
        if not number.isascii() or not number.isdigit():
            raise ValueError("Enter digits only; spaces and hyphens are allowed while typing.")
        if not BANK_ACCOUNT_NUMBER_MIN_LENGTH <= len(number) <= BANK_ACCOUNT_NUMBER_MAX_LENGTH:
            raise ValueError(f"Bank account number must be {BANK_ACCOUNT_NUMBER_MIN_LENGTH} to {BANK_ACCOUNT_NUMBER_MAX_LENGTH} digits.")
        return number

    @field_validator("bank_nominee_phone", mode="before")
    @classmethod
    def validate_nominee_phone(cls, value: str | None, info: ValidationInfo) -> str | None:
        if info.data.get("role", UserRole.student) not in ROLES_REQUIRING_BANK_DETAILS:
            return None
        if value is None or not str(value).strip():
            raise ValueError("Nominee phone number is required.")
        phone = re.sub(r"[ -]", "", str(value).strip())
        if not NOMINEE_PHONE_PATTERN.match(phone):
            raise ValueError("Enter a valid phone number (7 to 15 digits, optionally starting with +).")
        return phone

    @field_validator("referred_by", mode="before")
    @classmethod
    def clean_referred_by(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(str(value).split())
        return cleaned or None

    @field_validator("national_id")
    @classmethod
    def validate_national_id(cls, v: str | None) -> str | None:
        # Blank means "not provided"; store NULL so the unique constraint allows many.
        v = (v or "").strip()
        if not v:
            return None
        if not NID_PATTERN.match(v):
            raise ValueError(
                "National ID must be the 10-digit number on your National ID Card "
                "(numbers only, no spaces or dashes)."
            )
        return v

    @field_validator("terms_accepted")
    @classmethod
    def validate_terms(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Terms and Conditions to register.")
        return v


class UserUpdate(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=32)
    gender: Optional[str] = Field(default=None, max_length=20)
    citizenship: Optional[str] = Field(default=None, max_length=100)
    passport_number: Optional[str] = Field(default=None, max_length=50)
    target_course_level: Optional[str] = Field(default=None, max_length=50)
    target_field: Optional[str] = Field(default=None, max_length=255)
    target_country: Optional[str] = Field(default=None, max_length=100)
    parent_name: Optional[str] = Field(default=None, max_length=150)
    parent_phone: Optional[str] = Field(default=None, max_length=50)
    parent_email: Optional[EmailStr] = None

    @field_validator("phone", mode="before")
    @classmethod
    def validate_profile_phone(cls, value: str | None) -> str | None:
        return normalize_phone(value, required=False)


class UserOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    # These columns are nullable in the database (older/incomplete accounts
    # can legitimately have no profile details yet; National ID is optional).
    national_id: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    citizenship: Optional[str] = None
    passport_number: Optional[str] = None
    target_course_level: Optional[str] = None
    target_field: Optional[str] = None
    target_country: Optional[str] = None
    parent_name: Optional[str] = None
    parent_phone: Optional[str] = None
    parent_email: Optional[EmailStr] = None
    phone: Optional[str] = None
    has_id_front: bool = False
    has_id_back: bool = False
    is_active: bool
    is_verified: bool
    is_approved: bool
    # Computed from the three flags above: "active", "pending", "unverified" or "disabled".
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


def normalize_phone(value: str | None, *, required: bool) -> str | None:
    """Normalize the account owner's phone without echoing submitted values in errors."""
    if value is None or not str(value).strip():
        if required:
            raise ValueError("Enter your phone number.")
        return None
    phone = re.sub(r"[ -]", "", str(value).strip())
    if not (NEPAL_PHONE_PATTERN.fullmatch(phone) or INTERNATIONAL_PHONE_PATTERN.fullmatch(phone)):
        raise ValueError("Enter a valid phone number.")
    return phone


class RegisterResponse(BaseModel):
    """Same answer whether or not the address was already registered, so sign-up can't be used to find out."""
    message: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)  # same ceiling as registration; stops huge bodies reaching bcrypt


class StaffOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr

    class Config:
        from_attributes = True


class PendingUserOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    has_id_front: bool = False
    has_id_back: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class StaffUserOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool
    is_approved: bool
    has_id_photos: bool = False
    has_id_front: bool = False
    has_id_back: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class UserListPage(BaseModel):
    items: list[StaffUserOut]
    total: int
    page: int
    page_size: int


class VerifyEmailResponse(BaseModel):
    pending_approval: bool = False
    message: Optional[str] = None
    # True when the response also set the sign-in cookies (code entered in the browser).
    # A link token only verifies; the person then signs in with their password.
    signed_in: bool = False
    status: Optional[str] = None


class VerifyEmailRequest(BaseModel):
    """Either the token from the emailed link, or the email address plus the 6-digit code."""
    token: Optional[str] = Field(default=None, max_length=2048)
    email: Optional[EmailStr] = None
    code: Optional[str] = Field(default=None, max_length=12)

    @model_validator(mode="after")
    def token_or_code(self):
        if not self.token and not (self.email and self.code):
            raise ValueError("Open the link from your email, or enter your email address and code.")
        return self


class ResendRequest(BaseModel):
    email: EmailStr


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(max_length=12)
    new_password: str = Field(min_length=8, max_length=128)
