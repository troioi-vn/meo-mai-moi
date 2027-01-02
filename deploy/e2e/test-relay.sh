#!/usr/bin/env bash
# Exercise both sides without access to a host listener, DNS, or the real demo.
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
host=""
cleanup() {
    if [ -n "$host" ]; then docker rm -f "$host" >/dev/null; fi
    rm -rf "$tmp"
}
trap cleanup EXIT

hostname=fixture.test
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$hostname" \
    -addext "subjectAltName=DNS:$hostname" -keyout "$tmp/key" -out "$tmp/cert" 2>/dev/null

# Stand in for nginx and MailHog in a disposable "host" namespace.
cat >"$tmp/host.mjs" <<'JS'
import { readFileSync } from 'node:fs'
import https from 'node:https'
import http from 'node:http'

const read = name => readFileSync('/relay/' + name, 'utf8')
https.createServer({ key: read('key'), cert: read('cert') }, (req, res) => {
  if (req.url === '/__e2e_fixture') {
    switch (read('mode')) {
      case 'demo': return res.end('<html>demo</html>')
      case 'missing': return res.writeHead(404).end()
      case 'redirect': return res.writeHead(302, { location: '/' }).end()
    }
  }
  res.end('meo-e2e-fixture')
}).listen(443, '127.0.0.2')
http.createServer((req, res) => res.end('mail')).listen(18025, '127.0.0.1')
await import('/relay.mjs')
JS

# The stub only runs after the HTTPS guard. A distinct exit code also checks
# that the relay propagates a failed suite to the reporting script.
cat >"$tmp/playwright" <<'SH'
#!/bin/sh
set -eu
test "$1" = test
test "$2" = "two words"
test "$(curl -fsS http://127.0.0.1:8025/api/v2/messages)" = mail
echo started
exit 42
SH
chmod +x "$tmp/playwright"

image="${1:-node:24-bookworm}"
common=(--rm --network none --user "$(id -u):$(id -g)" --cap-drop ALL -v "$PWD/relay.mjs:/relay.mjs:ro")
for invalid in 0.0.0.0:8025 127.0.0.1:65536; do
    if docker run "${common[@]}" "$image" node /relay.mjs host "$invalid" >"$tmp/log" 2>&1; then
        exit 1
    fi
    grep -q 'Invalid MailHog loopback binding' "$tmp/log"
done

host="$(docker run -d "${common[@]}" -v "$tmp:/relay" "$image" node /relay/host.mjs host 127.0.0.1:18025)"
for ((i=0; i<100; i++)); do
    [ -S "$tmp/8025.sock" ] && break
    sleep 0.1
done
[ -S "$tmp/8025.sock" ] || { docker logs "$host"; exit 1; }

for mode in fixture demo missing redirect untrusted; do
    printf %s "$mode" >"$tmp/mode"
    trust=()
    if [ "$mode" != untrusted ]; then trust=(-e NODE_EXTRA_CA_CERTS=/relay/cert); fi
    status=0
    docker run "${common[@]}" -v "$tmp:/relay:ro" -w /work \
        -v "$tmp/playwright:/work/node_modules/.bin/playwright:ro" \
        --add-host "$hostname:127.0.0.2" \
        -e PLAYWRIGHT_BASE_URL="https://$hostname" "${trust[@]}" \
        "$image" node /relay.mjs runner "two words" >"$tmp/log" 2>&1 || status=$?
    case "$mode" in
        fixture) [ "$status" = 42 ] && grep -qx started "$tmp/log" ;;
        untrusted) [ "$status" = 1 ] && grep -qi 'self.signed' "$tmp/log" ;;
        *) [ "$status" = 1 ] && grep -q 'Fixture marker missing' "$tmp/log" ;;
    esac || { cat "$tmp/log"; exit 1; }
    echo "Passed $mode"
done
