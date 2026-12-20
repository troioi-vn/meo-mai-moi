#!/usr/bin/env bash
# Run after a local build. No shared stack, real credentials or network access.
set -euo pipefail
cd "$(dirname "$0")/.."

docker run --rm -i --network none --entrypoint bash \
    -v "$PWD/backend/nginx-docker.conf:/etc/nginx/sites-available/default:ro" \
    -v "$PWD/backend/www.conf:/usr/local/etc/php-fpm.d/www.conf:ro" \
    -v "$PWD/deploy/nginx:/deploy/nginx:ro" \
    -v "$PWD/utils/nginx-media-location.sh:/utils/nginx-media-location.sh:ro" \
    -v "$PWD/utils/nginx-media-env.sh:/utils/nginx-media-env.sh:ro" \
    meomaimoi/backend:local -eu <<'CONTAINER'
# Use separate nginx processes so the app listener can fail independently.
# Replace the public TLS listeners with one private HTTP listener. Keep the
# routing, headers and logging directives.
cat >/tmp/media.env <<'ENV'
MEDIA_WEB_UPSTREAM=http://127.0.0.1:8085
MEDIA_WEB_BUCKET=fixture
MEDIA_WEB_FALLBACK=1
ENV
for template in /deploy/nginx/*.conf.template; do
    grep -q '__REVERB_PORT__' "$template" || continue
    log_name=$(basename "$template" .conf.template)
    sed -e "s/__LOG_NAME__/$log_name/g" -e '/^    listen .*443/,$d' \
        -e 's/__BACKEND_PORT__/80/g' -e 's/__REVERB_PORT__/8080/g' "$template" \
        | /utils/nginx-media-location.sh /tmp/media.env 80
    echo '    listen 18080;'
    echo '}'
done > /tmp/public.conf

cat >/var/www/public/index.php <<'PHP'
<?php
if ($_SERVER['SCRIPT_NAME'] !== '/index.php' || $_SERVER['HTTP_HOST'] !== $_SERVER['HTTP_X_EXPECT_HOST']
    || ($_SERVER['HTTP_REFERER'] ?? '') !== ($_SERVER['HTTP_X_EXPECT_REFERER'] ?? '')) {
    http_response_code(400);
    exit;
}
if (str_starts_with($_SERVER['REQUEST_URI'], '/auth/telegram/callback?')) {
    if ($_GET['code'] !== 'probe-code' || $_GET['state'] !== 'probe-state') {
        http_response_code(400);
        exit;
    }
    header('Referrer-Policy: no-referrer');
    header('Location: /login');
}
PHP
test "$(grep -c 'listen 18080;' /tmp/public.conf)" = 2
echo 'pid /tmp/proxy.pid; events {} http { include /tmp/public.conf; }' >/tmp/proxy.conf
# Stand-ins for Reverb and the storage bucket. Reject incorrect forwarding
# even if the proxy itself keeps the sensitive header out of the logs.
cat >/tmp/upstreams.conf <<'NGINX'
pid /tmp/upstreams.pid;
events {}
http {
    server {
        listen 8080;
        if ($http_referer != $http_x_expect_referer) { return 400; }
        if ($http_connection != upgrade) { return 400; }
        location /app { return 204; }
    }
    server {
        listen 8085;
        if ($http_referer != $http_x_expect_referer) { return 400; }
        if ($host != fixture) { return 400; }
        location = /photo.jpg { return 200 "image"; }
        location = /legacy.jpg { return 404; }
        location / { return 400; }
    }
}
NGINX
mkdir -p /var/www/public/storage
echo legacy >/var/www/public/storage/legacy.jpg
nginx -c /tmp/upstreams.conf
php-fpm -D
nginx -t
nginx
nginx -t -c /tmp/proxy.conf
nginx -c /tmp/proxy.conf
mapfile -t hosts < <(awk '/^    server_name / {sub(/;$/, "", $2); print $2}' /tmp/public.conf)
test "${#hosts[@]}" = 2
base=http://127.0.0.1:18080
callback='auth/telegram/callback?code=probe-code&state=probe-state'
get() {
    curl -sS -o /dev/null -D /tmp/headers -w '%{http_code}' \
        -H "Host: $1" -H "X-Expect-Host: $1" -H "X-Expect-Referer: ${4:-}" \
        -e "${3:-}" "$base/$2"
}
for host in "${hosts[@]}"; do
    test "$(get "$host" "$callback")" = 302
    test "$(grep -ic '^Referrer-Policy:' /tmp/headers)" = 1
    grep -qi '^Referrer-Policy: no-referrer' /tmp/headers
    test "$(get "$host" api/settings/public "$base/$callback")" = 200
    grep -qi '^Referrer-Policy: strict-origin-when-cross-origin' /tmp/headers
    test "$(get "$host" api/settings/public "$base/login" "$base/login")" = 200
    test "$(get "$host" apple-touch-icon.png "$base/$callback")" = 204
    test "$(get "$host" app/key "$base/login" "$base/login")" = 204
    test "$(get "$host" storage/photo.jpg "$base/$callback")" = 200
    grep -qi '^Content-Security-Policy: .*sandbox' /tmp/headers
    test "$(get "$host" _private_media/storage/photo.jpg)" = 404
    test "$(curl -sS -o /dev/null -w '%{http_code}' -H "Host: $host" -e "$base/$callback" -X POST "$base/storage/photo.jpg")" = 403
    test "$(get "$host" storage/legacy.jpg "$base/$callback")" = 200
    test "$(get "$host" storage/photo.jpg "$base/login" "$base/login")" = 200
    test "$(get "$host" storage/legacy.jpg)" = 200
    grep -q 'GET /auth/telegram/callback HTTP' "/var/log/nginx/${host}_access.log"
done
grep -q 'GET /auth/telegram/callback HTTP' /var/log/nginx/access.log
grep -q 'GET /index.php' /var/log/php-fpm-access.log

check_outage() {
    for host in "${hosts[@]}"; do
        test "$(get "$host" "$callback")" = 502
        test "$(get "$host" api/settings/public "$base/$callback")" = 502
        test "$(get "$host" api/control)" = 502
    done
}
rm /var/run/php-fpm/php-fpm.sock
check_outage
grep -q 'GET /api/control HTTP' /var/log/nginx/error.log
nginx -s quit
for i in {1..50}; do
    test -e /run/nginx.pid || break
    sleep 0.1
done
test ! -e /run/nginx.pid
check_outage
# A bucket miss still reaches the (now unavailable) application fallback.
for host in "${hosts[@]}"; do
    test "$(get "$host" storage/legacy.jpg "$base/$callback")" = 502
    test "$(get "$host" storage/legacy.jpg)" = 502
done
nginx -s quit -c /tmp/upstreams.conf
for i in {1..50}; do
    test -e /tmp/upstreams.pid || break
    sleep 0.1
done
test ! -e /tmp/upstreams.pid
for host in "${hosts[@]}"; do
    for path in apple-touch-icon.png app/key storage/photo.jpg; do
        test "$(get "$host" "$path" "$base/$callback")" = 502
        test "$(get "$host" "$path")" = 502
        grep -qF "GET /$path HTTP" "/var/log/nginx/${host}_error.log"
    done
    grep -q 'GET /storage/legacy.jpg HTTP' "/var/log/nginx/${host}_error.log"
    grep -q 'GET /api/control HTTP' "/var/log/nginx/${host}_error.log"
done
if grep -lF probe- /var/log/nginx/*.log /var/log/php-fpm*.log; then
    echo "Found a callback parameter or referrer in the logs" >&2
    exit 1
else
    test "$?" = 1
fi
echo 'Public proxy callback checks passed'
CONTAINER
