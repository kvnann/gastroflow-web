#!/bin/sh
# Starts the built image with a good and a bad API_URL: the good one must serve config.js and a
# CSP that allows both the http(s) and the ws(s) origin; the bad one must stop the container.
set -eu
image="${1:?usage: smoke-image.sh <image>}"
name="gf-web-smoke-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -e API_URL=https://api.example.com "$image" >/dev/null
sleep 5
config="$(docker exec "$name" cat /tmp/gf/www/config.js)"
csp="$(docker exec "$name" sh -c 'cat /tmp/gf/conf/*.inc')"
case "$config" in *'"apiUrl":"https://api.example.com"'*) ;; *) echo "config.js wrong: $config" >&2; exit 1 ;; esac
case "$csp" in *"connect-src 'self' https://api.example.com wss://api.example.com;"*) ;; *) echo "CSP wrong: $csp" >&2; exit 1 ;; esac
docker rm -f "$name" >/dev/null

docker run -d --name "$name" -e 'API_URL=https://api.example.com/path' "$image" >/dev/null
sleep 5
if [ "$(docker inspect -f '{{.State.Running}}' "$name")" = "true" ]; then
  echo "container with an invalid API_URL is still running" >&2
  exit 1
fi
echo "image smoke check passed"
