#!/usr/bin/env bash
# Run after a local build. No shared stack, real credentials or network access.
set -euo pipefail
cd "$(dirname "$0")/.."

docker run --rm -i --network none --entrypoint bash \
    -v "$PWD/backend/nginx-docker.conf:/etc/nginx/sites-available/default:ro" \
    -v "$PWD/backend/www.conf:/usr/local/etc/php-fpm.d/www.conf:ro" \
    -v "$PWD/deploy/nginx:/templates:ro" \
    meomaimoi/backend:local -eu <<'CONTAINER'
# Run both proxy layers together. Replace the public TLS listeners with one
# private HTTP listener, keeping the routing, headers and logging directives.
for template in /templates/*.conf.template; do
    grep -q '__REVERB_PORT__' "$template" || continue
    sed -e '/^    listen .*443/,$d' -e 's/__BACKEND_PORT__/80/g' \
        -e 's/__REVERB_PORT__/8080/g' "$template"
    echo '    listen 18080;'
    echo '}'
done > /etc/nginx/conf.d/public.conf

cat >/var/www/public/index.php <<'PHP'
<?php
if ($_SERVER['SCRIPT_NAME'] !== '/index.php' || $_GET['code'] !== 'probe-code'
    || $_GET['state'] !== 'probe-state' || $_SERVER['HTTP_HOST'] !== $_SERVER['HTTP_X_EXPECT_HOST']) {
    http_response_code(400);
    exit;
}
if (str_starts_with($_SERVER['REQUEST_URI'], '/auth/telegram/callback?')) {
    header('Referrer-Policy: no-referrer');
    header('Location: /login');
}
PHP
test "$(grep -c 'listen 18080;' /etc/nginx/conf.d/public.conf)" = 2
php-fpm -D
nginx -t
nginx
for host in $(awk '/^    server_name / {sub(/;$/, "", $2); print $2}' /etc/nginx/conf.d/public.conf); do
    base=http://127.0.0.1:18080
    get() {
        curl -sS -o /dev/null -D /tmp/headers -w '%{http_code}' \
            -H "Host: $host" -H "X-Expect-Host: $host" \
            -e "$base/auth/telegram/callback?code=probe-referrer" \
            "$base/$1?code=probe-code&state=probe-state"
    }
    test "$(get auth/telegram/callback)" = 302
    test "$(grep -ic '^Referrer-Policy:' /tmp/headers)" = 1
    grep -qi '^Referrer-Policy: no-referrer' /tmp/headers
    test "$(get api/settings/public)" = 200
    grep -qi '^Referrer-Policy: strict-origin-when-cross-origin' /tmp/headers
    grep -q 'GET /auth/telegram/callback HTTP' "/var/log/nginx/${host}_access.log"
done
grep -q 'GET /auth/telegram/callback HTTP' /var/log/nginx/access.log
grep -q 'GET /index.php' /var/log/php-fpm-access.log
# Nginx normally logs the whole request when the upstream is down.
rm /var/run/php-fpm/php-fpm.sock
test "$(get auth/telegram/callback)" = 502
if grep -lF probe- /var/log/nginx/*.log /var/log/php-fpm*.log; then
    echo "Found a callback parameter or referrer in the logs" >&2
    exit 1
fi
echo 'Public proxy callback checks passed'
CONTAINER
