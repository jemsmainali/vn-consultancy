"""Encryption helpers for private ID-photo objects; legacy unencrypted objects remain readable."""

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.core.config import settings

ID_FILE_HEADER = b"VNENC1"


def encrypt_id_file(data: bytes) -> bytes:
    key = settings.ID_FILES_ENCRYPTION_KEY.strip()
    if not key:
        raise HTTPException(503, "ID photo storage is not configured.") from None
    try:
        encrypted = Fernet(key.encode("ascii")).encrypt(data)
    except (ValueError, UnicodeEncodeError):
        raise HTTPException(503, "ID photo storage is not configured.") from None
    return ID_FILE_HEADER + encrypted


def decrypt_id_file(data: bytes) -> bytes:
    if not data.startswith(ID_FILE_HEADER):
        return data
    key = settings.ID_FILES_ENCRYPTION_KEY.strip()
    if not key:
        raise HTTPException(503, "ID photo storage is not configured.") from None
    try:
        return Fernet(key.encode("ascii")).decrypt(data[len(ID_FILE_HEADER):])
    except (ValueError, UnicodeEncodeError, InvalidToken):
        raise HTTPException(500, "The stored ID photo could not be read.") from None
