"""Public CI: synthetic data only; no private manifest, secrets or network."""
import hashlib
import io
import urllib.request
from email.message import Message
import importlib.util
import pathlib
import tempfile
import unittest
from concurrent.futures import Future
from unittest.mock import MagicMock, patch

ROOT = pathlib.Path(__file__).resolve().parent.parent / "import"


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


stage = load("stage_rental_photos")
render = load("render_rental_import")
BODY = b"synthetic photo bytes"
ROW = {
    "image_id": "synthetic-image",
    "target_path": "test/photo.jpg",
    "source_bucket": "listing-photos",
    "source_key": "test/photo.jpg",
    "sha256": hashlib.sha256(BODY).hexdigest(),
    "bytes": str(len(BODY)),
    "content_type": "image/jpeg",
}


class ImportSafety(unittest.TestCase):
    def test_privileged_requests_never_follow_redirects(self):
        # Exercise urllib's real redirect dispatch without real network or keys.
        class FakeHTTPS(urllib.request.HTTPSHandler):
            def __init__(self, code, location):
                super().__init__()
                self.code = code
                self.location = location
                self.seen = []

            def https_open(self, req):
                self.seen.append(req.full_url)
                headers = Message()
                headers["Location"] = self.location
                response = urllib.response.addinfourl(
                    io.BytesIO(b"redirect"), headers, req.full_url, self.code)
                response.msg = "Redirect"
                return response

        build = urllib.request.build_opener
        for code in (301, 302, 303, 307, 308):
            for location in (stage.LEGACY + "/other",
                             "https://other.example.invalid/object",
                             "http://other.example.invalid/object"):
                with self.subTest(code=code, location=location):
                    handler = FakeHTTPS(code, location)
                    with patch.object(stage.urllib.request, "build_opener",
                                      side_effect=lambda *handlers: build(*handlers, handler)):
                        result = stage.request(stage.LEGACY + "/storage/v1/object/test",
                                               "GET", {"Authorization": "Bearer synthetic",
                                                       "apikey": "synthetic"})
                    self.assertEqual(result, (code, b"redirect"))
                    self.assertEqual(handler.seen, [stage.LEGACY + "/storage/v1/object/test"])

    def test_interrupt_cancels_pending_transfers(self):
        pending = Future()
        running = Future()
        running.set_running_or_notify_cancel()
        pool = MagicMock()
        pool.submit.side_effect = [running, pending]
        with patch.object(stage, "ThreadPoolExecutor", return_value=pool), patch.object(
                stage, "as_completed", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                stage.stage([ROW, ROW], stage.LEGACY, "synthetic-key", None, 1)
        self.assertTrue(pending.cancelled())
        self.assertTrue(running.running())
        pool.shutdown.assert_called_once_with(wait=False, cancel_futures=True)

    def test_interrupt_during_submission_cancels_pending_transfers(self):
        pending = Future()
        pool = MagicMock()
        pool.submit.side_effect = [pending, KeyboardInterrupt]
        with patch.object(stage, "ThreadPoolExecutor", return_value=pool):
            with self.assertRaises(KeyboardInterrupt):
                stage.stage([ROW, ROW], stage.LEGACY, "synthetic-key", None, 1)
        self.assertTrue(pending.cancelled())
        pool.shutdown.assert_called_once_with(wait=False, cancel_futures=True)

    def test_existing_identical_photo_is_not_overwritten(self):
        with patch.object(stage, "request", return_value=(200, BODY)) as req:
            stage.upload(ROW, BODY, stage.TARGET, "synthetic-key")
        self.assertEqual(req.call_count, 1)
        self.assertEqual(req.call_args.args[1], "GET")

    def test_conflicting_photo_is_not_overwritten(self):
        with patch.object(stage, "request", return_value=(200, b"other")) as req:
            with self.assertRaisesRegex(RuntimeError, "conflicting existing object"):
                stage.upload(ROW, BODY, stage.TARGET, "synthetic-key")
        self.assertEqual(req.call_count, 1)

    def test_new_photo_uses_no_upsert_and_readback(self):
        with patch.object(stage, "request", side_effect=[(404, b""), (200, b""), (200, BODY)]) as req:
            stage.upload(ROW, BODY, stage.TARGET, "synthetic-key")
        self.assertEqual(req.call_args_list[1].args[2]["x-upsert"], "false")

    def test_readback_mismatch_is_rejected(self):
        with patch.object(stage, "request", side_effect=[(404, b""), (200, b""), (200, b"other")]):
            with self.assertRaisesRegex(RuntimeError, "read-back hash mismatch"):
                stage.upload(ROW, BODY, stage.TARGET, "synthetic-key")

    def test_source_mismatch_is_rejected(self):
        with patch.object(stage, "request", return_value=(200, b"other")):
            with self.assertRaisesRegex(RuntimeError, "bytes do not match"):
                stage.fetch_source(ROW, stage.LEGACY, "synthetic-key")

    def test_unreviewed_payload_and_manifest_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / "tampered.json"
            path.write_text("[]")
            with self.assertRaisesRegex(ValueError, "reviewed SHA-256"):
                render.render("apartments", path)
            with self.assertRaises(SystemExit):
                stage.read_manifest(path, None)

    def test_wrong_target_refused_before_network(self):
        with patch.object(stage, "read_manifest", return_value=[ROW]), patch.object(stage, "request") as req:
            with patch.dict(stage.os.environ, {
                "LEGACY_SUPABASE_URL": stage.LEGACY,
                "LEGACY_SERVICE_ROLE_KEY": "synthetic",
                "TARGET_SUPABASE_URL": stage.LEGACY,
            }), patch("sys.argv", ["stage", "--manifest", "unused", "--apply"]):
                with self.assertRaisesRegex(SystemExit, "Unexpected development target"):
                    stage.main()
            req.assert_not_called()

    def test_existing_public_bucket_refused(self):
        with patch.object(stage, "read_manifest", return_value=[ROW]), patch.object(stage, "request", return_value=(200, b'{"public":true}')) as req:
            with patch.dict(stage.os.environ, {
                "LEGACY_SUPABASE_URL": stage.LEGACY,
                "LEGACY_SERVICE_ROLE_KEY": "synthetic",
                "TARGET_SUPABASE_URL": stage.TARGET,
                "TARGET_SERVICE_ROLE_KEY": "synthetic",
            }), patch("sys.argv", ["stage", "--manifest", "unused", "--apply"]):
                with self.assertRaisesRegex(SystemExit, "not private"):
                    stage.main()
            self.assertEqual(req.call_count, 1)


if __name__ == "__main__":
    unittest.main()
