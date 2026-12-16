#!/usr/bin/env bash
# Smoke test of a running app (the Docker container or the deployed service):
# pages, health, an event type, a booking, and an overlapping booking of another type -> 409.
# Usage: scripts/smoke.sh http://localhost:8080   (needs curl and jq)
# It creates data: two event types and a booking.
set -euo pipefail

base="${1:?usage: scripts/smoke.sh <base-url>}"
base="${base%/}"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# expect <status> <method> <path> [json-body]: prints the response body.
expect() {
  local want="$1" method="$2" path="$3" body="${4:-}" response status
  local args=(-sS -w '\n%{http_code}' -X "$method")
  if [ -n "$body" ]; then
    args+=(-H 'Content-Type: application/json' --data "$body")
  fi
  response="$(curl "${args[@]}" "$base$path")"
  status="${response##*$'\n'}"
  response="${response%$'\n'*}"
  echo "$method $path -> $status" >&2
  [ "$status" = "$want" ] || fail "$method $path: expected $want, got $status: $response"
  printf '%s\n' "$response"
}

for page in / /book /admin; do
  expect 200 GET "$page" | grep -qi '<!doctype html>' || fail "$page is not the frontend page"
done
expect 200 GET /api/health | jq -e '.status == "ok"' >/dev/null || fail "health is not ok"
expect 404 GET /api/no-such-route | jq -e . >/dev/null || fail "unknown /api path is not JSON"

short="$(expect 201 POST /api/event-types '{"title":"Smoke 15 минут","durationMinutes":15}' | jq -r .id)"
long="$(expect 201 POST /api/event-types '{"title":"Smoke 30 минут","durationMinutes":30}' | jq -r .id)"
expect 200 GET /api/event-types | jq -e --arg id "$short" 'any(.[]; .id == $id)' >/dev/null ||
  fail "the new event type is not listed"

start="$(expect 200 GET "/api/event-types/$long/slots" |
  jq -r '[.days[].slots[] | select(.status == "free")][0].startsAt // empty')"
[ -n "$start" ] || fail "no free slot in the window"

booking="$(jq -nc --arg t "$long" --arg s "$start" \
  '{eventTypeId: $t, startsAt: $s, guestName: "Smoke Гость", guestEmail: "smoke@example.com"}')"
id="$(expect 201 POST /api/bookings "$booking" | jq -r .id)"
expect 200 GET /api/bookings | jq -e --arg id "$id" 'any(.[]; .id == $id)' >/dev/null ||
  fail "the booking is not in the owner's list"

overlap="$(jq -nc --arg t "$short" --arg s "$start" \
  '{eventTypeId: $t, startsAt: $s, guestName: "Smoke Второй", guestEmail: "second@example.com"}')"
expect 409 POST /api/bookings "$overlap" | jq -e '.code == "slot_taken"' >/dev/null ||
  fail "the overlapping booking was not rejected as slot_taken"

echo "smoke OK: $base"
