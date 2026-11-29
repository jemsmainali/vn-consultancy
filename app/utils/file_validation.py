"""
Never trust a client-supplied filename or Content-Type header.
This module sniffs the actual file bytes to determine what a file really is,
and generates a safe random name to store it under.
"""
import os
import uuid
from io import BytesIO
import warnings

import magic
from fastapi import UploadFile, HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.id_files import encrypt_id_file
from app.core.storage import get_storage

CHUNK_BYTES = 64 * 1024
MAX_IMAGE_UPLOAD_BYTES = settings.MAX_IMAGE_UPLOAD_BYTES
MAX_IMAGE_DIMENSION = 6000
MAX_REENCODED_IMAGE_DIMENSION = 2000
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION


def _reencode_image(contents: bytes) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(contents)) as source:
                if source.width > MAX_IMAGE_DIMENSION or source.height > MAX_IMAGE_DIMENSION:
                    raise HTTPException(400, "Image dimensions are too large.")
                source.load()
                oriented = ImageOps.exif_transpose(source)
                if oriented.mode in ("RGBA", "LA") or "transparency" in oriented.info:
                    rgba = oriented.convert("RGBA")
                    clean = Image.new("RGB", rgba.size, (255, 255, 255))
                    clean.paste(rgba, mask=rgba.getchannel("A"))
                else:
                    clean = oriented.convert("RGB")
                clean.thumbnail(
                    (MAX_REENCODED_IMAGE_DIMENSION, MAX_REENCODED_IMAGE_DIMENSION),
                    Image.Resampling.LANCZOS,
                )
                output = BytesIO()
                clean.save(output, format="JPEG", quality=85, optimize=True)
                return output.getvalue()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(400, "The image could not be decoded.") from None


async def validate_and_save_upload(
    file: UploadFile,
    subfolder: str = "documents",
    allowed_mimes: list[str] | None = None,
    max_bytes: int | None = None,
    too_large_status: int = 400,
    safe_image_errors: bool = False,
    reencode_image: bool = False,
    encrypt_at_rest: bool = False,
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

    if reencode_image:
        contents = _reencode_image(contents)
        detected_mime = "image/jpeg"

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

    stored_contents = encrypt_id_file(contents) if encrypt_at_rest else contents
    await get_storage().save(subfolder, stored_filename, stored_contents, detected_mime)

    return {
        "stored_filename": stored_filename,
        "original_filename": os.path.basename(file.filename or "unnamed"),
        "mime_type": detected_mime,
        "size_bytes": size,
    }
