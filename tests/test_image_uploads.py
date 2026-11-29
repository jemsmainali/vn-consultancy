import asyncio
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from cryptography.fernet import Fernet
from fastapi import HTTPException, UploadFile
from PIL import Image

from app.core.config import settings
from app.core.id_files import ID_FILE_HEADER, decrypt_id_file
from app.core.storage import LocalStorage, _backend_for
from app.utils.file_validation import MAX_IMAGE_UPLOAD_BYTES, validate_and_save_upload


def image_bytes(fmt="PNG", size=(24, 12), exif=None):
    output = io.BytesIO()
    image = Image.new("RGB", size, (20, 80, 140))
    image.save(output, format=fmt, exif=exif or b"")
    return output.getvalue()


class ImageUploadTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.key = Fernet.generate_key().decode("ascii")
        _backend_for.cache_clear()
        self.settings = patch.multiple(
            settings,
            UPLOAD_DIR=self.tmp.name,
            STORAGE_BACKEND="local",
            ID_FILES_ENCRYPTION_KEY=self.key,
            MAX_UPLOAD_MB=10,
            MAX_IMAGE_UPLOAD_BYTES=MAX_IMAGE_UPLOAD_BYTES,
        )
        self.settings.start()
        _backend_for.cache_clear()
        self.addCleanup(self._cleanup)

    def _cleanup(self):
        _backend_for.cache_clear()
        self.settings.stop()
        self.tmp.cleanup()

    @staticmethod
    def upload(data, filename="photo.jpg"):
        return UploadFile(filename=filename, file=io.BytesIO(data))

    @staticmethod
    def run_async(coro):
        return asyncio.run(coro)

    def validate_image(self, data, filename="photo.jpg", encrypt=False):
        return self.run_async(validate_and_save_upload(
            self.upload(data, filename), subfolder="id_documents" if encrypt else "profile_photos",
            allowed_mimes=["image/jpeg", "image/png", "image/webp"],
            max_bytes=MAX_IMAGE_UPLOAD_BYTES, too_large_status=413, safe_image_errors=True,
            reencode_image=True, encrypt_at_rest=encrypt,
        ))

    def test_jpeg_png_and_webp_are_decoded_and_reencoded_to_clean_jpeg(self):
        for fmt in ("JPEG", "PNG", "WEBP"):
            with self.subTest(fmt=fmt):
                result = self.validate_image(image_bytes(fmt), f"anything.{fmt.lower()}")
                self.assertTrue(result["stored_filename"].endswith(".jpg"))
                raw = (Path(self.tmp.name) / "profile_photos" / result["stored_filename"]).read_bytes()
                decoded = Image.open(io.BytesIO(raw))
                self.assertEqual(decoded.format, "JPEG")
                self.assertEqual(decoded.size, (24, 12))

    def test_exif_is_removed_and_long_edge_is_resized(self):
        exif = Image.Exif()
        exif[274] = 6
        raw = image_bytes("JPEG", (2600, 1000), exif=exif)
        result = self.validate_image(raw)
        saved = (Path(self.tmp.name) / "profile_photos" / result["stored_filename"]).read_bytes()
        decoded = Image.open(io.BytesIO(saved))
        self.assertEqual(decoded.format, "JPEG")
        self.assertEqual(decoded.size, (769, 2000))
        self.assertFalse(decoded.getexif())

    def test_id_image_is_encrypted_on_disk_and_legacy_plaintext_stays_readable(self):
        result = self.validate_image(image_bytes(), encrypt=True)
        stored = (Path(self.tmp.name) / "id_documents" / result["stored_filename"]).read_bytes()
        self.assertTrue(stored.startswith(ID_FILE_HEADER))
        self.assertFalse(stored.startswith(b"\xff\xd8"))
        decrypted = decrypt_id_file(stored)
        self.assertTrue(decrypted.startswith(b"\xff\xd8"))
        self.assertEqual(decrypt_id_file(decrypted), decrypted)

    def test_missing_encryption_key_never_writes_plain_id_image(self):
        with patch.object(settings, "ID_FILES_ENCRYPTION_KEY", ""):
            with self.assertRaises(HTTPException) as error:
                self.validate_image(image_bytes(), encrypt=True)
        self.assertEqual(error.exception.status_code, 503)
        self.assertFalse(list((Path(self.tmp.name) / "id_documents").glob("*")) if (Path(self.tmp.name) / "id_documents").exists() else [])

    def test_signature_rejects_pdf_svg_executable_and_renamed_text(self):
        payloads = (
            (b"%PDF-1.4\nnot-an-image", "renamed.jpg"),
            (b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", "renamed.png"),
            (b"MZ" + b"\x00" * 64, "renamed.webp"),
            (b"this is only text", "renamed.jpg"),
        )
        for payload, filename in payloads:
            with self.subTest(filename=filename, prefix=payload[:4]):
                with self.assertRaises(HTTPException) as error:
                    self.validate_image(payload, filename)
                self.assertEqual(error.exception.status_code, 400)
                self.assertTrue(filename not in str(error.exception.detail))
                self.assertTrue(payload.decode("latin1") not in str(error.exception.detail))

    def test_undecodable_and_over_dimension_images_are_rejected(self):
        with self.assertRaises(HTTPException) as broken:
            self.validate_image(b"\xff\xd8\xff\xe0" + b"not a JPEG")
        self.assertEqual(broken.exception.status_code, 400)
        too_wide = image_bytes("PNG", (6001, 2))
        with self.assertRaises(HTTPException) as large:
            self.validate_image(too_wide)
        self.assertEqual(large.exception.status_code, 400)

    def test_image_limit_is_413_but_document_limit_remains_ten_megabytes(self):
        oversized_image = b"\x89PNG\r\n\x1a\n" + b"x" * (MAX_IMAGE_UPLOAD_BYTES + 1)
        with self.assertRaises(HTTPException) as image_error:
            self.validate_image(oversized_image)
        self.assertEqual(image_error.exception.status_code, 413)

        document = b"%PDF-1.4\n" + b"0" * (5 * 1024 * 1024)
        saved = self.run_async(validate_and_save_upload(self.upload(document, "document.pdf")))
        self.assertGreater(saved["size_bytes"], MAX_IMAGE_UPLOAD_BYTES)
        self.assertTrue((Path(self.tmp.name) / "documents" / saved["stored_filename"]).is_file())


if __name__ == "__main__":
    unittest.main()
