"""
Never trust a client-supplied filename or Content-Type header.
This module sniffs the actual file bytes to determine what a file really is,
and generates a safe random name to store it under.
"""
import os
import uuid

import magic
from fastapi import UploadFile, HTTPException

from app.core.config import settings
from app.core.storage import get_storage

CHUNK_BYTES = 64 * 1024
MAX_IMAGE_UPLOAD_BYTES = settings.MAX_IMAGE_UPLOAD_BYTES


async def validate_and_save_upload(
    file: UploadFile,
    subfolder: str = "documents",
    allowed_mimes: list[str] | None = None,
    max_bytes: int | None = None,
    too_large_status: int = 400,
    safe_image_errors: bool = False,
) -> dict:
    """
    Reads the file in bounded chunks, verifies size + real MIME type, and writes it
    to disk under a randomly generated name. Returns metadata to store in the DB.

    `allowed_mimes` overrides settings.allowed_mime_list for this call
    (e.g. profile photos should only ever accept images, never PDFs).

    Raises HTTPException(400) if the file fails validation.
    """
    allowed = allowed_mimes if allowed_mimes is not None else settings.allowed_mime_list
    upload_limit = max_bytes if max_bytes is not None else settings.MAX_UPLOAD_MB * 1024 * 1024

    # Read in small chunks and stop as soon as the limit is passed, so an oversized
    # upload is refused without ever being held in memory in full.
    chunks: list[bytes] = []
    size = 0
    while chunk := await file.read(CHUNK_BYTES):
        size += len(chunk)
        if size > upload_limit:
            if safe_image_errors:
                raise HTTPException(too_large_status, "Each photo must be 5 MB or smaller.")
            raise HTTPException(too_large_status, f"File exceeds {settings.MAX_UPLOAD_MB}MB limit")
        chunks.append(chunk)
    contents = b"".join(chunks)

    if size == 0:
        raise HTTPException(400, "Uploaded file is empty")

    # Sniff real content type from bytes - ignore whatever the client claims.
    detected_mime = magic.from_buffer(contents, mime=True)
    if detected_mime not in allowed:
        if safe_image_errors:
            raise HTTPException(400, "Unsupported image format.")
        raise HTTPException(
            400,
            f"File type '{detected_mime}' is not allowed. "
            f"Allowed: {', '.join(allowed)}",
        )

    ext_map = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/avif": ".avif",
    }
    ext = ext_map.get(detected_mime, "")

    # Random filename - never derive the stored name from user input. This is
    # what prevents path traversal (e.g. "../../etc/passwd") and collisions.
    stored_filename = f"{uuid.uuid4().hex}{ext}"

    await get_storage().save(subfolder, stored_filename, contents, detected_mime)

    return {
        "stored_filename": stored_filename,
        "original_filename": os.path.basename(file.filename or "unnamed"),
        "mime_type": detected_mime,
        "size_bytes": size,
    }
