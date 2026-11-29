#!/usr/bin/env bash
set -euo pipefail

api_origin="$1"
client_origin="$2"
curl --fail --silent --show-error --retry 4 --max-time 30 "${api_origin}/health" >/dev/null

# The configured service challenges for a Draft Duck bearer before calling Yahoo.
status="$(curl --silent --show-error --max-time 30 --output /dev/null --write-out '%{http_code}' "${api_origin}/yahoo/leagues")"
if [[ "$status" != 401 ]]; then
    printf 'The Yahoo leagues endpoint returned %s. Expected a session challenge (401).\n' "$status" >&2
    exit 1
fi

header_value() {
    awk -v name="$1" 'tolower($0) ~ "^" name ":" {
        sub(/^[^:]*:[[:space:]]*/, "")
        sub(/\r$/, "")
        print
    }'
}

# Check the browser's authenticated read and sign-out preflights at the same API origin.
check_preflight() {
    local method="$1" path="$2" headers allow_origin methods allowed_headers
    headers="$(curl --fail --silent --show-error --max-time 30 --request OPTIONS \
        --header "Origin: $client_origin" --header "Access-Control-Request-Method: $method" \
        --header 'Access-Control-Request-Headers: authorization' --dump-header - --output /dev/null "${api_origin}${path}")"
    allow_origin="$(header_value access-control-allow-origin <<< "$headers")"
    methods="$(header_value access-control-allow-methods <<< "$headers")"
    allowed_headers="$(header_value access-control-allow-headers <<< "$headers")"
    if [[ "$allow_origin" != "$client_origin" ]] ||
        ! grep -Eq "(^|,)[[:space:]]*$method([[:space:]]*,|$)" <<< "$methods" ||
        ! grep -Eiq '(^|,)[[:space:]]*authorization([[:space:]]*,|$)' <<< "$allowed_headers"; then
        printf 'CORS preflight failed for %s %s from %s.\n' "$method" "$path" "$client_origin" >&2
        exit 1
    fi
}

check_preflight GET /yahoo/leagues
check_preflight DELETE /auth/yahoo/session
