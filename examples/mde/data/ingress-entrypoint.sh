#!/bin/sh
# Syntax validation is not proof of Railway ownership of the ranges.
set -eu
set -f
fail() {
  echo 'MDE ingress requires valid, explicitly scoped trusted edge CIDRs' >&2
  exit 1
}
ranges=${MDE_TRUSTED_EDGE_CIDRS:-}
[ -n "$ranges" ] || fail
validated=""
# shellcheck disable=SC2086
for range in $ranges; do
  case "$range" in
    *[!0-9a-fA-F:./]*|*/*/*|/*|*/) fail ;;
    */*) ;;
    *) fail ;;
  esac
  prefix=${range##*/}
  case "$prefix" in
    ''|0*|*[!0-9]*) fail ;;
  esac
  validated="${validated:+$validated }$range"
done
[ -n "$validated" ] || fail
export MDE_TRUSTED_EDGE_CIDRS="$validated"
if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  fail
fi
exec "$@"
