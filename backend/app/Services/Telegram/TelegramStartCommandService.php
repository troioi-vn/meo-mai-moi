<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use App\Services\SignInMethods;
use App\Services\TelegramUserAuthService;

class TelegramStartCommandService
{
    public function __construct(
        private readonly TelegramOnboarding $onboarding,
        private readonly SignInMethods $methods,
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
                $error = $this->methods->prove($param, 'telegram', $data);
                $this->botApi->sendMessage($chatId, $this->localeService->trans($error ?? 'confirm_in_account', [], $locale));

                return;
            } else {
                $context = $this->contextFor($param);
                if ($context === false) {
                    $this->botApi->sendMessage($chatId, $this->localeService->trans('invalid_login_handshake', [], $locale));

                    return;
                }

                $locale = $this->localeService->resolve($chatId, null, $context['locale']);
                $user = $this->userAuthService->authenticate($data);
                $redirectPath = $context['redirect_path'];
                if (! $user) {
                    $token = $this->onboarding->start($data, $redirectPath, $locale, 'bot');
                    $this->botApi->sendChoices($chatId,
                        $this->localeService->trans('used_before', [], $locale),
                        $this->localeService->trans('existing_account', [], $locale),
                        $this->localeService->trans('create_account', [], $locale),
                        $token, $redirectPath);

                    return;
                }
            }
        } catch (TelegramIdentityConflict $conflict) {
            $this->botApi->sendMessage($chatId, $this->localeService->trans($conflict->reason, [], $locale));

            return;
        }

        $locale = $this->localeService->resolve($chatId, $user, $locale);
        $this->accountFlowService->sendLoginOptions($chatId, $user, $locale, $redirectPath, 'welcome_back');
    }

    /** @param array<string, mixed> $callback */
    public function choose(array $callback): void
    {
        $chat = $callback['message']['chat'] ?? [];
        $id = (int) ($callback['from']['id'] ?? 0);
        if (($chat['type'] ?? null) !== 'private' || $id <= 0 || (string) ($chat['id'] ?? '') !== (string) $id
            || ! preg_match('/^create_([a-zA-Z0-9]{40})$/D', (string) ($callback['data'] ?? ''), $matches)) {
            return;
        }
        $this->botApi->acknowledge((string) ($callback['id'] ?? ''));
        $chatId = (string) $id;
        try {
            $flow = $this->onboarding->takeBotChoice($matches[1], $id);
            $user = $this->userAuthService->register($flow['data'], $flow['locale']);
            $this->accountFlowService->sendLoginOptions($chatId, $user, $flow['locale'], $flow['redirect'], 'welcome_created');
        } catch (TelegramIdentityConflict $conflict) {
            $this->botApi->sendMessage($chatId, $this->localeService->trans($conflict->reason, [], $this->localeService->resolve($chatId)));
        }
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
