<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use App\Models\User;
use App\Services\TelegramUserAuthService;

class TelegramStartCommandService
{
    public function __construct(
        private readonly TelegramLoginLinkService $loginLinkService,
        private readonly TelegramLocaleService $localeService,
        private readonly TelegramIdentityService $identityService,
        private readonly TelegramAccountFlowService $accountFlowService,
        private readonly TelegramBotApiService $botApi,
        private readonly TelegramUserAuthService $userAuthService,
    ) {}

    /** @param array<string, mixed> $message */
    public function handle(string $text, string $chatId, array $message): void
    {
        $from = $message['from'] ?? null;
        if (! is_array($from) || (int) ($from['id'] ?? 0) <= 0 || (string) $from['id'] !== $chatId) {
            $locale = $this->localeService->resolve($chatId);
            $this->botApi->sendMessage($chatId, $this->localeService->trans('identify_error', [], $locale));

            return;
        }

        $param = explode(' ', $text, 2)[1] ?? null;
        $data = $this->identityService->dataFromMessageUser($from);
        $data['telegram_chat_id'] = $chatId;
        $locale = $this->localeService->resolve($chatId, null, null, $from['language_code'] ?? null);
        try {
            if (is_string($param) && $param !== '' && ! $this->isLoginContext($param)) {
                $target = User::where('telegram_link_token', $param)
                    ->where('telegram_link_token_expires_at', '>', now())->first();
                if (! $target) {
                    $this->botApi->sendMessage($chatId, $this->localeService->trans('invalid_token', [], $locale));

                    return;
                }

                // A link created before a disconnect must not reclaim the ID.
                $data['auth_date'] = $target->telegram_link_token_expires_at->copy()
                    ->subMinutes(TelegramIdentityService::LINK_MINUTES)->timestamp;
                $user = $this->identityService->link($target, $data, $param);
                $key = 'linked';
                $redirectPath = null;
            } else {
                $context = $this->contextFor($param);
                if ($context === false) {
                    $this->botApi->sendMessage($chatId, $this->localeService->trans('invalid_login_handshake', [], $locale));

                    return;
                }

                $locale = $this->localeService->resolve($chatId, null, $context['locale']);
                $result = $this->userAuthService->findOrCreate($data, $locale);
                $user = $result['user'];
                $key = $result['created'] ? 'welcome_created' : 'welcome_back';
                $redirectPath = $context['redirect_path'];
            }
        } catch (TelegramIdentityConflict $conflict) {
            $this->botApi->sendMessage($chatId, $this->localeService->trans($conflict->reason, [], $locale));

            return;
        }

        $locale = $this->localeService->resolve($chatId, $user, $locale);
        $this->accountFlowService->sendLoginOptions($chatId, $user, $locale, $redirectPath, $key);
    }

    /** @return array{locale: ?string, redirect_path: ?string}|false */
    private function contextFor(?string $param): array|false
    {
        if (is_string($param) && preg_match('/^hs_([A-Za-z0-9]{32})$/', $param, $matches) === 1) {
            return $this->loginLinkService->context($matches[1]) ?? false;
        }

        return [
            'locale' => null,
            'redirect_path' => null,
        ];
    }

    private function isLoginContext(string $param): bool
    {
        return $param === 'login'
            || preg_match('/^hs_[A-Za-z0-9]{32}$/', $param) === 1;
    }
}
