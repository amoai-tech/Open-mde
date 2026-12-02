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
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BUCKET = "listing-photos"
MANIFEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rental_photos.csv")
FIELDS = ["image_id", "listing_id", "source_bucket", "source_key", "target_path",
          "sort_order", "source_url", "bytes", "sha256", "content_type"]


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"missing required environment variable {name}")
    return value.rstrip("/")


def read_manifest(limit: int | None) -> list[dict]:
    with open(MANIFEST, newline="") as handle:
        rows = list(csv.DictReader(handle))
    if [*rows[0]] != FIELDS:
        sys.exit("rental_photos.csv has an unexpected header")
    if len(rows) != 500:
        sys.exit(f"rental_photos.csv must contain 500 rows, found {len(rows)}")
    for row in rows:
        if len(row["sha256"]) != 64 or int(row["bytes"]) <= 0:
            sys.exit(f"invalid hash or size for image {row['image_id']}")
        if not row["target_path"] or row["target_path"].startswith("/"):
            sys.exit(f"invalid target path for image {row['image_id']}")
    return rows[:limit] if limit else rows


def request(url: str, method: str, headers: dict, body: bytes | None = None):
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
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
    status, _ = request(
        f"{target}/storage/v1/object/{BUCKET}/{path}", "POST",
        {"apikey": key, "Authorization": f"Bearer {key}",
         "Content-Type": row["content_type"] or "application/octet-stream",
         "x-upsert": "true", "cache-control": "3600"}, body)
    if status not in (200, 201):
        raise RuntimeError(f"target {row['image_id']}: HTTP {status}")
    status, check = request(
        f"{target}/storage/v1/object/{BUCKET}/{path}", "GET",
        {"apikey": key, "Authorization": f"Bearer {key}"})
    if status != 200 or hashlib.sha256(check).hexdigest() != row["sha256"]:
        raise RuntimeError(f"target {row['image_id']}: read-back hash mismatch")
    return row["image_id"]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true",
                        help="upload to the target; without it, verify sources only")
    parser.add_argument("--create-bucket", action="store_true",
                        help="create the private listing-photos bucket when missing")
    parser.add_argument("--limit", type=int, default=None, help="process only N rows")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()

    rows = read_manifest(args.limit)
    legacy = env("LEGACY_SUPABASE_URL")
    legacy_key = env("LEGACY_SERVICE_ROLE_KEY")
    target = target_key = None
    if args.apply:
        target = env("TARGET_SUPABASE_URL")
        target_key = env("TARGET_SERVICE_ROLE_KEY")
        if args.create_bucket:
            status, body = request(
                f"{target}/storage/v1/bucket", "POST",
                {"apikey": target_key, "Authorization": f"Bearer {target_key}",
                 "Content-Type": "application/json"},
                json.dumps({"id": BUCKET, "name": BUCKET, "public": False}).encode())
            if status not in (200, 201) and b"already exists" not in body:
                sys.exit(f"could not create {BUCKET}: HTTP {status} {body[:200]!r}")

    staged = 0

    def process(row: dict) -> bool:
        row, body = fetch_source(row, legacy, legacy_key)
        if args.apply:
            upload(row, body, target, target_key)
        return True

    try:
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            for _ in pool.map(process, rows):
                staged += 1
                if staged % 25 == 0:
                    print(f"{'uploaded' if args.apply else 'verified'} {staged}/{len(rows)}",
                          flush=True)
    except Exception as error:  # noqa: BLE001 - operator tool reports and stops
        print(f"stopped after {staged} objects: {error}", file=sys.stderr)
        return 1

    total = sum(int(row["bytes"]) for row in rows)
    print(f"{'staged' if args.apply else 'verified'} {staged} objects, {total} bytes")
    if not args.apply:
        print("dry run only; rerun with --apply to upload")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
