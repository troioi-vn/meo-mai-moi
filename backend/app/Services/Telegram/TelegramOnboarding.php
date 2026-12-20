<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use App\Models\User;
use App\Services\FrontendPathService;
use App\Services\TelegramUserAuthService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

use function Illuminate\Support\defer;

class TelegramOnboarding
{
    public function __construct(
        private TelegramUserAuthService $auth,
        private TelegramIdentityService $identity,
        private FrontendPathService $paths,
        private TelegramAccountFlowService $bot,
        private TelegramLocaleService $locales,
    ) {}

    /** @param array<string, mixed> $data */
    public function start(array $data, ?string $path, string $locale, string $step, bool $fromBot = false): string
    {
        $token = Str::random(40);
        $expires = now()->addMinutes(5);
        Cache::put($this->key($token), [
            'data' => $data, 'redirect' => $this->paths->sanitize($path), 'locale' => $locale,
            'step' => $step, 'from_bot' => $fromBot, 'expires' => $expires,
        ], $expires);

        return $token;
    }

    private function key(string $token): string
    {
        return 'telegram-onboarding:'.hash('sha256', $token);
    }

    /** @return array<string, mixed> */
    private function read(string $token): array
    {
        $flow = Cache::get($this->key($token));
        if (! is_array($flow) || $flow['expires']->isPast()) {
            throw new TelegramIdentityConflict('invalid_token');
        }

        return $flow;
    }

    // Both buttons in a private bot message spend the same challenge. A Web App
    // launch needs its own signed proof of the same Telegram identity.
    /** @return array<string, mixed> */
    public function takeBotChoice(string $token, int $id): array
    {
        $flow = $this->read($token);
        if ($flow['step'] !== 'bot' || $flow['data']['telegram_user_id'] !== $id) {
            throw new TelegramIdentityConflict('invalid_token');
        }
        $this->spend($token);

        return $flow;
    }

    private function spend(string $token): void
    {
        // Cache::pull is a read followed by a delete, not an atomic claim.
        if (! Cache::add($this->key($token).':spent', true, 600)) {
            throw new TelegramIdentityConflict('invalid_token');
        }
        Cache::forget($this->key($token));
    }

    /** @return array{redirect: ?string}|null */
    public function existing(string $token): ?array
    {
        try {
            $flow = $this->read($token);

            return $flow['step'] === 'existing' ? ['redirect' => $flow['redirect']] : null;
        } catch (TelegramIdentityConflict) {
            return null;
        }
    }

    /**
     * Login evidence comes exclusively from the web session. The submitted ID
     * identifies the account the visitor actually saw on the confirmation page.
     *
     * @param  array{token:string, id:int, google?:string, email?:string, session?:bool}|null  $account
     * @return array<string, mixed>
     */
    public function act(string $token, string $action, ?User $user, ?array $account, ?int $confirmedId, bool $origin): array
    {
        return Cache::lock($this->key($token).':lock', 10)->block(3, function () use ($token, $action, $user, $account, $confirmedId, $origin): array {
            if ($action === 'resume') {
                $done = Cache::pull($this->key($token).':linked');
                if ($done) {
                    return $this->resume($done, $user);
                }
                $action = 'status';
            }

            $flow = $this->read($token);
            if ($action === 'cancel') {
                $this->spend($token);

                return ['redirect' => $flow['redirect'], 'step' => 'cancelled'];
            }
            if ($flow['step'] === 'conflict') {
                throw new TelegramIdentityConflict('conflict', $flow['redirect']);
            }
            $data = $flow['data'];
            $result = [
                'redirect' => $flow['redirect'],
                'telegram' => ($data['telegram_username'] ? '@'.$data['telegram_username'].' ' : '').'#'.$data['telegram_user_id'],
            ];
            if ($flow['step'] === 'choice' && ! $user) {
                return $result + $this->choose($token, $action, $flow);
            }
            if ($flow['step'] !== 'existing' || ! in_array($action, ['status', 'confirm'], true)) {
                throw new TelegramIdentityConflict('invalid_token');
            }
            if (! $user && $action === 'status') {
                return $result + ['step' => 'existing'];
            }
            if (! $account || $account['token'] !== $token || $account['id'] !== $user?->id
                || ($action === 'confirm' && $confirmedId !== $account['id'])) {
                throw new TelegramIdentityConflict('invalid_token');
            }

            try {
                $review = $this->review($token, $user, $data, $account, $action === 'confirm');
            } catch (TelegramIdentityConflict $e) {
                if ($e->reason === 'invalid_token') {
                    throw $e;
                }
                // Keep the exit available on reload, but discard all proof under
                // the same lock. A later change of ownership cannot revive it.
                Cache::put($this->key($token), [
                    'step' => 'conflict', 'redirect' => $flow['redirect'], 'expires' => $flow['expires'],
                ], $flow['expires']);
                throw new TelegramIdentityConflict('conflict', $flow['redirect']);
            }
            if (! $origin && $review['step'] === 'linked') {
                Cache::put($this->key($token).':linked', ['id' => $user->id, 'data' => $data, 'redirect' => $result['redirect']], 60);
            }

            if ($flow['from_bot'] && $review['step'] === 'linked') {
                // Keep Telegram network calls outside the lock and the HTTP response.
                defer(function () use ($data, $user, $flow): void {
                    $linked = User::where('telegram_user_id', $data['telegram_user_id'])->find($user->id);
                    if ($linked) {
                        $chatId = (string) $data['telegram_user_id'];
                        $locale = $this->locales->resolve($chatId, $linked, $flow['locale']);
                        $this->bot->sendLoginOptions($chatId, $linked, $locale, $flow['redirect'], 'welcome_back');
                    }
                });
            }

            return $result + $review;
        });
    }

    /**
     * @param  array<string, mixed>  $flow
     * @return array<string, mixed>
     */
    private function choose(string $token, string $action, array $flow): array
    {
        if ($action === 'create') {
            $this->spend($token);

            return ['step' => 'created', 'login' => $this->auth->register($flow['data'], $flow['locale'])];
        }
        if ($action === 'existing') {
            $flow['step'] = 'existing';
            Cache::put($this->key($token), $flow, $flow['expires']);
        } elseif ($action !== 'status') {
            throw new TelegramIdentityConflict('invalid_token');
        }

        return ['step' => $flow['step']];
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array{token:string, id:int, google?:string, email?:string, session?:bool}  $account
     * @return array<string, mixed>
     */
    private function review(string $token, User $user, array $data, array $account, bool $confirm): array
    {
        return DB::transaction(function () use ($token, $user, $data, $account, $confirm): array {
            $target = $this->identity->linkTarget($user, $data);
            $sameIdentity = isset($account['google'])
                ? $target->google_id === $account['google']
                : (($account['session'] ?? false) || $target->canSignInWithPassword())
                    && $target->email === ($account['email'] ?? null);
            if (! $target->hasVerifiedEmail() || ! $sameIdentity || $target->is_banned) {
                // The sign-in proof is stale. It does not establish a Telegram ownership conflict.
                throw new TelegramIdentityConflict('invalid_token');
            }
            if ($confirm) {
                $this->spend($token);
                $this->identity->link($target, $data);

                return ['step' => 'linked'];
            }

            return [
                'step' => 'confirm',
                'account_id' => $target->id,
                'account' => $target->name.' · '.($target->hasTelegramPlaceholderEmail() ? '#'.$target->id : $target->email),
            ];
        });
    }

    /**
     * Only the initiating Mini App session can redeem a browser confirmation.
     *
     * @param  array<string, mixed>  $done
     * @return array<string, mixed>
     */
    private function resume(array $done, ?User $user): array
    {
        $owner = DB::transaction(fn () => $this->identity->resolveForUpdate($done['data']));
        if (! $owner || $owner->id !== $done['id'] || ($user && ! $owner->is($user))) {
            throw new TelegramIdentityConflict;
        }

        return ['step' => 'linked', 'login' => $owner, 'redirect' => $done['redirect']];
    }
}
