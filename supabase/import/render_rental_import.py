#!/usr/bin/env python3
"""Render a reviewed private SAN-1777 payload into operator SQL on stdout.

Pipe directly to psql with pipefail; never log or commit rendered SQL.
The payload stays outside the public repository. No network access.
"""
import argparse
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
REVIEWED = {
    "apartments": (45, "8f557ea4807791c7b8bd7b2d5948b82c2eeff2915aacec74cba94584d9b757b5", "import_legacy_rentals.sql"),
    "images": (500, "2f38edcd5aa4ebe298fad48a01e4c14c550283dc415f476def467f9f7d3c01b7", "import_legacy_rental_images.sql"),
}


def render(kind: str, path: pathlib.Path) -> str:
    count, digest, template = REVIEWED[kind]
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Private payload differs from reviewed SHA-256")
    rows = json.loads(raw)
    if not isinstance(rows, list) or len(rows) != count or len({r["id"] for r in rows}) != count:
        raise ValueError("Unexpected payload rows or IDs")
    sql = (ROOT / template).read_text()
    marker = "-- PRIVATE_PAYLOAD"
    if sql.count(marker) != 1:
        raise ValueError("Missing or repeated payload marker")
    # Hex encoding avoids SQL quoting and psql meta-command injection.
    return sql.replace(marker, "select set_config('mde.import_payload', convert_from(decode('" + raw.hex() + "','hex'),'UTF8'), true) \\gset")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=REVIEWED)
    parser.add_argument("payload", type=pathlib.Path)
    args = parser.parse_args()
    try:
        result = render(args.kind, args.payload)
    except (OSError, ValueError, KeyError) as error:
        sys.exit(str(error))
    sys.stdout.write(result)


if __name__ == "__main__":
    main()
