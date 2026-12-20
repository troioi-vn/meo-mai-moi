<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use League\OAuth2\Client\Provider\GenericProvider;
use stdClass;
use Throwable;

final class TelegramOidc
{
    private const ISSUER = 'https://oauth.telegram.org';

    public static function enabled(): bool
    {
        return config('telegram.oidc.enabled') === true
            && preg_match('/^[1-9][0-9]*$/D', (string) config('telegram.oidc.client_id'))
            && filled(config('telegram.oidc.client_secret'))
            && filled(config('telegram.user_bot.token'))
            && filled(config('telegram.user_bot.username'))
            && filled(config('telegram.user_bot.webhook_secret_token'));
    }

    private function callback(): string
    {
        return rtrim(config('app.url'), '/').'/auth/telegram/callback';
    }

    private function key(string $session): string
    {
        return 'telegram-oidc:'.hash('sha256', $session);
    }

    public function start(string $session, ?string $path, string $locale, ?int $account = null, ?string $proof = null): string
    {
        $provider = new GenericProvider([
            'clientId' => config('telegram.oidc.client_id'),
            'redirectUri' => $this->callback(),
            'urlAuthorize' => self::ISSUER.'/auth',
            'urlAccessToken' => self::ISSUER.'/token',
            'urlResourceOwnerDetails' => '', // All claims come from the signed ID token.
            'pkceMethod' => GenericProvider::PKCE_METHOD_S256,
        ]);
        $nonce = Str::random(40);
        $url = $provider->getAuthorizationUrl(['scope' => 'openid profile', 'nonce' => $nonce]);

        // One current attempt per browser. Keep the destination a little longer
        // than the authorization so an expired callback can still offer the bot.
        Cache::put($this->key($session), [
            'state' => $provider->getState(), 'verifier' => $provider->getPkceCode(),
            'nonce' => $nonce, 'issued' => now()->getTimestampMs(),
            'account' => $account, 'proof' => $proof, 'path' => $path, 'locale' => $locale,
        ], 600);

        return $url;
    }

    /** @return array<string, mixed>|null */
    public function claim(string $session, mixed $state, ?int $account): ?array
    {
        $flow = Cache::get($this->key($session));
        if (! $flow || ! is_string($state) || ! hash_equals($flow['state'], $state)
            || $flow['account'] !== $account || ($flow['proof'] !== null) !== ($account !== null)
            || ! Cache::add('telegram-oidc-spent:'.$state, true, 600)) {
            return null;
        }

        return $flow;
    }

    /**
     * @param  array<string, mixed>  $flow
     * @return array<string, mixed>|null
     */
    public function exchange(array $flow, mixed $code): ?array
    {
        if (! self::enabled() || ! is_string($code) || blank($code) || $flow['issued'] <= now()->subMinutes(5)->getTimestampMs()) {
            return null;
        }

        try {
            $client = (string) config('telegram.oidc.client_id');
            $response = Http::asForm()->withoutRedirecting()->timeout(8)
                ->withBasicAuth($client, config('telegram.oidc.client_secret'))
                ->post(self::ISSUER.'/token', [
                    'grant_type' => 'authorization_code', 'client_id' => $client, 'code' => $code,
                    'redirect_uri' => $this->callback(), 'code_verifier' => $flow['verifier'],
                ]);
            $jwt = $response->json('id_token');
            if (! $response->ok() || ! is_string($jwt) || $response->json('error') !== null) {
                return null;
            }

            $jwks = Http::withoutRedirecting()->timeout(5)->get(self::ISSUER.'/.well-known/jwks.json');
            if (! $jwks->ok()) {
                return null;
            }
            $keys = array_filter($jwks->json('keys'), static fn ($key) => ($key['alg'] ?? null) === 'RS256'
                && ($key['kty'] ?? null) === 'RSA' && filled($key['kid'] ?? null)
                && ($key['use'] ?? 'sig') === 'sig' && in_array('verify', $key['key_ops'] ?? ['verify'], true));
            $claims = JWT::decode($jwt, JWK::parseKeySet(['keys' => $keys]));
        } catch (Throwable) {
            // Provider exceptions may contain credentials or the token response.
            return null;
        }

        return $this->profile($claims, $client, $flow['nonce'], $flow['issued']);
    }

    /** @return array<string, mixed>|null */
    private function profile(stdClass $claims, string $client, string $nonce, int $issued): ?array
    {
        $now = time();
        if ($issued <= now()->subMinutes(5)->getTimestampMs()) {
            return null;
        }
        if (($claims->iss ?? null) !== self::ISSUER || ($claims->aud ?? null) !== $client
            || (property_exists($claims, 'azp') && $claims->azp !== $client)
            || ! is_string($claims->sub ?? null) || blank($claims->sub) || strlen($claims->sub) > 255
            || ! is_string($claims->nonce ?? null) || ! hash_equals($nonce, $claims->nonce)
            || ! is_int($claims->iat ?? null) || $claims->iat < intdiv($issued, 1000) || $claims->iat > $now
            || ! is_int($claims->exp ?? null) || $claims->exp <= $now
            || (property_exists($claims, 'nbf') && (! is_int($claims->nbf) || $claims->nbf > $now))) {
            return null;
        }

        // Only the signed profile ID identifies a bot user. Never derive a delivery
        // address from the profile, even on first registration.
        $id = $claims->id ?? null;
        if ((! is_int($id) && ! is_string($id)) || ! preg_match('/^[1-9][0-9]{0,15}$/D', (string) $id)
            || (int) $id > 4503599627370495) {
            return null;
        }

        return [
            'telegram_user_id' => (int) $id,
            'telegram_username' => $this->text($claims->preferred_username ?? null),
            'telegram_first_name' => $this->text($claims->name ?? null),
            'telegram_last_name' => null,
            'auth_date_ms' => $issued,
        ];
    }

    private function text(mixed $value): ?string
    {
        return is_string($value) && filled($value) ? mb_substr(trim($value), 0, 128) : null;
    }
}
