<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\Settings;
use App\Services\Translation\TranslationSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TranslationSettingsServiceTest extends TestCase
{
    use RefreshDatabase;

    private TranslationSettingsService $service;

    protected function setUp(): void
    {
        parent::setUp();

        $this->service = app(TranslationSettingsService::class);
    }

    public function test_encrypts_and_decrypts_api_key(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-test-secret-key',
        );

        $this->assertSame('sk-test-secret-key', $this->service->getApiKey());
        $this->assertTrue($this->service->hasApiKey());

        $stored = Settings::get('translation.openrouter_api_key');
        $this->assertIsString($stored);
        $this->assertNotSame('sk-test-secret-key', $stored);
    }

    public function test_keeps_existing_api_key_when_saving_without_new_key(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-existing-key',
        );

        $this->service->save(
            model: 'deepseek/deepseek-chat-v3-0324',
            promptTemplate: 'Updated: {text}',
            sourceLanguage: 'vi',
            apiKey: null,
        );

        $this->assertSame('sk-existing-key', $this->service->getApiKey());
        $this->assertSame('deepseek/deepseek-chat-v3-0324', $this->service->getModel());
        $this->assertSame('Updated: {text}', $this->service->getPromptTemplate());
        $this->assertSame('vi', $this->service->getSourceLanguage());
    }

    public function test_build_prompt_substitutes_text_placeholder(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate to Vietnamese: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-test',
        );

        $prompt = $this->service->buildPrompt('Hello world');

        // The substitution still happens, but the text now arrives fenced by a
        // per-call nonce so that untrusted content cannot break out of it and
        // address the model directly. See buildPrompt().
        $this->assertStringStartsWith('Translate to Vietnamese: -----BEGIN UNTRUSTED TEXT ', $prompt);
        $this->assertSame('Hello world', $this->fencedText($prompt));
    }

    /**
     * Pull the text back out from between the nonce markers.
     */
    private function fencedText(string $prompt): string
    {
        $this->assertSame(
            1,
            preg_match(
                '/-----BEGIN UNTRUSTED TEXT ([0-9a-f]{16})-----\n(.*)\n-----END UNTRUSTED TEXT \1-----/s',
                $prompt,
                $matches
            ),
        );

        return $matches[2];
    }

    public function test_get_masked_api_key_hides_middle_of_key(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-abcdefghijklmnop',
        );

        $masked = $this->service->getMaskedApiKey();

        $this->assertStringStartsWith('sk-abc', $masked);
        $this->assertStringEndsWith('mnop', $masked);
        $this->assertStringContainsString('...', $masked);
    }

    public function test_returns_default_model_and_prompt_when_not_configured(): void
    {
        $this->assertSame('openai/gpt-6-luna', $this->service->getModel());
        $this->assertSame('en', $this->service->getSourceLanguage());
        $this->assertStringContainsString('{text}', $this->service->getPromptTemplate());
        $this->assertStringContainsString('{source_language}', $this->service->getPromptTemplate());
    }

    public function test_apply_runtime_config_sets_laravel_openrouter_api_key(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-runtime-key',
        );

        $this->service->applyRuntimeConfig();

        $this->assertSame('sk-runtime-key', config('laravel-openrouter.api_key'));
    }

    public function test_invalid_encrypted_api_key_returns_null(): void
    {
        Settings::set('translation.openrouter_api_key', 'not-valid-encrypted-data');

        $this->assertNull($this->service->getApiKey());
        $this->assertFalse($this->service->hasApiKey());
    }

    public function test_is_allowed_model_rejects_unknown_models(): void
    {
        $this->assertTrue($this->service->isAllowedModel('tencent/hy4-flash'));
        $this->assertFalse($this->service->isAllowedModel('unknown/model'));
    }

    public function test_build_prompt_names_target_languages_after_a_stale_custom_template(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate into Vietnamese (vi) and Russian (ru): {text}',
            sourceLanguage: 'en',
        );

        $prompt = $this->service->buildPrompt('Hello world', sourceLanguage: 'en');
        $afterText = explode('-----END UNTRUSTED TEXT ', $prompt)[1];

        foreach (['es', 'vi', 'uk', 'ru'] as $locale) {
            $this->assertStringContainsString("<{$locale}>", $afterText);
        }
        $this->assertStringNotContainsString('<en>', $afterText);
        $this->assertStringContainsString('Never translate the names of pets', $afterText);
        $this->assertStringContainsString('Apart from those copied names, write each translation only in its own language', $afterText);

        $onlySpanish = $this->service->buildPrompt('Hello world', sourceLanguage: 'en', targetLocales: ['es']);
        $this->assertStringContainsString('<es>', $onlySpanish);
        $this->assertStringNotContainsString('<vi>', $onlySpanish);
    }

    public function test_build_prompt_ends_by_naming_a_single_target_language(): void
    {
        $prompt = $this->service->buildPrompt('Hello world', sourceLanguage: 'en', targetLocales: ['es']);

        $this->assertStringEndsWith('Target languages (1): Español (es). Write no other language.', $prompt);
    }

    public function test_build_prompt_ends_by_naming_every_target_language(): void
    {
        $prompt = $this->service->buildPrompt('Hello world', sourceLanguage: 'ru', targetLocales: ['en', 'es', 'vi', 'uk']);

        $this->assertStringEndsWith(
            'Target languages (4): English (en), Español (es), Tiếng Việt (vi), Українська (uk). Write no other language.',
            $prompt,
        );
    }

    public function test_build_prompt_substitutes_source_language_placeholder(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate from {source_language}: {text}',
            sourceLanguage: 'vi',
            apiKey: 'sk-test',
        );

        $prompt = $this->service->buildPrompt('Hello world');

        $this->assertStringStartsWith(
            'Translate from '.$this->service->formatSourceLanguageLabel('vi').': -----BEGIN UNTRUSTED TEXT ',
            $prompt,
        );
        $this->assertSame('Hello world', $this->fencedText($prompt));
    }

    public function test_build_prompt_uses_source_language_override(): void
    {
        $this->service->save(
            model: 'tencent/hy4-flash',
            promptTemplate: 'Translate from {source_language}: {text}',
            sourceLanguage: 'en',
            apiKey: 'sk-test',
        );

        $prompt = $this->service->buildPrompt('Hello world', sourceLanguage: 'uk');

        $this->assertStringStartsWith(
            'Translate from '.$this->service->formatSourceLanguageLabel('uk').': -----BEGIN UNTRUSTED TEXT ',
            $prompt,
        );
        $this->assertSame('Hello world', $this->fencedText($prompt));
    }

    public function test_is_allowed_source_language_rejects_unknown_locales(): void
    {
        $this->assertTrue($this->service->isAllowedSourceLanguage('en'));
        $this->assertFalse($this->service->isAllowedSourceLanguage('fr'));
    }
}
