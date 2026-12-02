#!/usr/bin/env python3
"""Stage the 500 selected SAN-1777 rental photos into the target Supabase.

The manifest ``rental_photos.csv`` records the source bucket and key, the target
``listing-photos`` path, the byte length and the SHA-256 of every object. This
script downloads each source object, checks the recorded hash, and (with
``--apply``) uploads it to the target bucket. It never prints credentials, never
deletes objects, and only writes the paths listed in the manifest.

Credentials come from the environment:
  LEGACY_SUPABASE_URL, LEGACY_SERVICE_ROLE_KEY   (read-only source)
  TARGET_SUPABASE_URL, TARGET_SERVICE_ROLE_KEY   (development target)

The default is a dry run. ``--apply`` performs the uploads; ``--create-bucket``
creates the private ``listing-photos`` bucket first. Bucket read policies for the
application are owned by the photo publishing task, not by this import.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BUCKET = "listing-photos"
MANIFEST_SHA256 = "46fed49f32185a00867ea222b74f87b31541e854494dffd0fd5339658e5acae8"
LEGACY = "https://zkwcbyxiwklihegjhuql.supabase.co"
TARGET = "https://gczueoawsjyockieqqqg.supabase.co"
FIELDS = ["image_id", "listing_id", "source_bucket", "source_key", "target_path",
          "sort_order", "source_url", "bytes", "sha256", "content_type"]


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"missing required environment variable {name}")
    return value.rstrip("/")


def read_manifest(manifest: pathlib.Path, limit: int | None) -> list[dict]:
    raw = manifest.read_bytes()
    if hashlib.sha256(raw).hexdigest() != MANIFEST_SHA256:
        sys.exit("Photo manifest differs from reviewed SHA-256")
    with io.StringIO(raw.decode("utf-8"), newline="") as handle:
        rows = list(csv.DictReader(handle))
    if not rows or [*rows[0]] != FIELDS:
        sys.exit("rental_photos.csv has an unexpected header")
    if len(rows) != 500:
        sys.exit(f"rental_photos.csv must contain 500 rows, found {len(rows)}")
    if len({row["image_id"] for row in rows}) != 500 or len({row["target_path"] for row in rows}) != 500:
        sys.exit("Duplicate photo ID or target path")
    for row in rows:
        if not re.fullmatch(r"[0-9a-f]{64}", row["sha256"]) or int(row["bytes"]) <= 0:
            sys.exit(f"invalid hash or size for image {row['image_id']}")
        if row["source_bucket"] not in {"listing-photos", "partner-assets"}:
            sys.exit("Unexpected source bucket")
        if any(not p or p.startswith("/") or ".." in p.split("/") for p in (row["source_key"], row["target_path"])):
            sys.exit(f"invalid target path for image {row['image_id']}")
    return rows[:limit] if limit else rows


def https_url(url: str) -> str:
    """Return url only when it is an absolute HTTPS URL, for urllib."""
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("request URL must be HTTPS")
    return url


class RejectRedirects(urllib.request.HTTPRedirectHandler):
    """Storage requests use privileged headers; never follow a redirect."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url: str, method: str, headers: dict, body: bytes | None = None):
    req = urllib.request.Request(https_url(url), data=body, method=method, headers=headers)
    try:
        # Use a per-request opener: no redirect may forward privileged headers.
        opener = urllib.request.build_opener(RejectRedirects())
        with opener.open(req, timeout=120) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        with error:
            return error.code, error.read()


def fetch_source(row: dict, legacy: str, key: str) -> tuple[dict, bytes]:
    path = urllib.parse.quote(row["source_key"], safe="/")
    status, body = request(
        f"{legacy}/storage/v1/object/{row['source_bucket']}/{path}", "GET",
        {"apikey": key, "Authorization": f"Bearer {key}"})
    if status != 200:
        raise RuntimeError(f"source {row['image_id']}: HTTP {status}")
    digest = hashlib.sha256(body).hexdigest()
    if len(body) != int(row["bytes"]) or digest != row["sha256"]:
        raise RuntimeError(f"source {row['image_id']}: bytes do not match the manifest")
    return row, body


def upload(row: dict, body: bytes, target: str, key: str) -> str:
    path = urllib.parse.quote(row["target_path"], safe="/")
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    url = f"{target}/storage/v1/object/{BUCKET}/{path}"
    status, check = request(url, "GET", headers)
    if status == 200:
        if len(check) != int(row["bytes"]) or hashlib.sha256(check).hexdigest() != row["sha256"]:
            raise RuntimeError(f"target {row['image_id']}: conflicting existing object")
        return row["image_id"]
    # Storage returns 400 or 404 for some missing-object responses; only try
    # an insert without overwrite, and require exact readback even on a race.
    if status not in (400, 404):
        raise RuntimeError(f"target {row['image_id']}: lookup HTTP {status}")
    status, _ = request(url, "POST", {**headers,
        "Content-Type": row["content_type"] or "application/octet-stream",
        "x-upsert": "false", "cache-control": "3600"}, body)
    if status not in (200, 201, 400, 409):
        raise RuntimeError(f"target {row['image_id']}: insert HTTP {status}")
    status, check = request(url, "GET", headers)
    if status != 200 or len(check) != int(row["bytes"]) or hashlib.sha256(check).hexdigest() != row["sha256"]:
        raise RuntimeError(f"target {row['image_id']}: read-back hash mismatch")
    return row["image_id"]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=pathlib.Path, required=True)
    parser.add_argument("--apply", action="store_true",
                        help="upload to the target; without it, verify sources only")
    parser.add_argument("--create-bucket", action="store_true",
                        help="create the private listing-photos bucket when missing")
    parser.add_argument("--limit", type=int, default=None, help="process only N rows")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    if args.limit is not None and not 1 <= args.limit <= 500:
        parser.error("--limit must be 1–500")
    if not 1 <= args.workers <= 16:
        parser.error("--workers must be 1–16")
    if args.apply and args.limit is not None:
        parser.error("--apply requires the complete manifest")
    return args


def target_credentials(create_bucket: bool) -> tuple[str, str]:
    target = env("TARGET_SUPABASE_URL")
    if target != TARGET:
        sys.exit("Unexpected development target project")
    target_key = env("TARGET_SERVICE_ROLE_KEY")
    headers = {"apikey": target_key, "Authorization": f"Bearer {target_key}"}
    bucket_url = f"{target}/storage/v1/bucket/{BUCKET}"
    status, body = request(bucket_url, "GET", headers)
    if status in (400, 404) and create_bucket:
        status, _ = request(
            f"{target}/storage/v1/bucket", "POST",
            {**headers, "Content-Type": "application/json"},
            json.dumps({"id": BUCKET, "name": BUCKET, "public": False}).encode())
        if status not in (200, 201, 400, 409):
            sys.exit(f"could not create private bucket: HTTP {status}")
        status, body = request(bucket_url, "GET", headers)
    if status != 200 or json.loads(body).get("public") is not False:
        sys.exit("Target bucket missing or not private")
    return target, target_key


def stage(rows: list[dict], legacy: str, legacy_key: str,
          upload_to: tuple[str, str] | None, workers: int) -> int:
    """Fetch and, when applying, upload one object per worker."""

    def process(row: dict) -> str:
        row, body = fetch_source(row, legacy, legacy_key)
        if upload_to is not None:
            return upload(row, body, *upload_to)
        return row["image_id"]

    staged = 0
    pool = ThreadPoolExecutor(max_workers=workers)
    futures = []
    try:
        for row in rows:
            futures.append(pool.submit(process, row))
        for future in as_completed(futures):
            future.result()
            staged += 1
            if staged % 25 == 0:
                print(f"{'uploaded' if upload_to else 'verified'} {staged}/{len(rows)}", flush=True)
    except (Exception, KeyboardInterrupt):  # noqa: BLE001 - cancel pending work and re-raise
        for future in futures:
            future.cancel()
        pool.shutdown(wait=False, cancel_futures=True)
        raise
    pool.shutdown(wait=True)
    return staged


def main() -> int:
    args = parse_args()
    rows = read_manifest(args.manifest, args.limit)
    legacy = env("LEGACY_SUPABASE_URL")
    if legacy != LEGACY:
        sys.exit("Unexpected legacy source project")
    legacy_key = env("LEGACY_SERVICE_ROLE_KEY")
    target = target_key = None
    if args.apply:
        target, target_key = target_credentials(args.create_bucket)

    try:
        staged = stage(rows, legacy, legacy_key,
                       (target, target_key) if args.apply else None, args.workers)
    except Exception as error:  # noqa: BLE001 - operator tool reports and stops
        print(f"stopped: {error}", file=sys.stderr)
        return 1

    total = sum(int(row["bytes"]) for row in rows)
    print(f"{'staged' if args.apply else 'verified'} {staged} objects, {total} bytes")
    if not args.apply:
        print("dry run only; rerun with --apply to upload")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
