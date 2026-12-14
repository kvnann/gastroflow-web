#!/bin/sh
# Runs before the envsubst hook (05 sorts before 20) so an invalid API_URL stops the
# container before nginx renders a CSP from it. The file is deliberately not executable: the
# entrypoint then sources it, so the exported API_WS_URL reaches the envsubst hook, and `exit`
# stops the container.

api_url="${API_URL-}"

# Origin only: the value is interpolated into the CSP and into a JS file, so anything
# beyond scheme, host and port (paths, quotes, whitespace, semicolons) is refused.
# The pattern is anchored on one line; the case rejects embedded newlines first.
case "$api_url" in
  *[[:space:]]*) api_url="" ;;
esac
if ! printf '%s' "$api_url" | grep -Eq '^https?://([A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?|\[[0-9A-Fa-f:.]+\])(:[0-9]{1,5})?$'; then
  echo "write-config: API_URL must be an http(s) origin without path, quotes or whitespace" >&2
  exit 1
fi

mkdir -p /tmp/gf/www /tmp/gf/conf
# The validated charset contains no JSON metacharacters, so no further escaping is needed.
printf 'window.__GF_CONFIG__={"apiUrl":"%s"}\n' "$api_url" > /tmp/gf/www/config.js

# Socket.IO connects with ws(s) to the API origin, which connect-src 'self' and the http(s)
# origin do not cover.
case "$api_url" in
  https://*) API_WS_URL="wss://${api_url#https://}" ;;
  *) API_WS_URL="ws://${api_url#http://}" ;;
esac
export API_WS_URL
