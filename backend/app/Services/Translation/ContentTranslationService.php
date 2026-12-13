<?php

declare(strict_types=1);

namespace App\Services\Translation;

use App\Jobs\TranslateContentField;
use App\Models\ContentTranslation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ContentTranslationService
{
    /**
     * @return array{
     *     original: string,
     *     original_locale: string,
     *     viewer_locale: string,
     *     translated: ?string,
     *     status: string,
     *     is_translated: bool,
     *     response_meta?: array<string, mixed>
     * }|null
     */
    public function present(Model $model, string $field, ?string $sourceLocale, ?string $text, string $viewerLocale): ?array
    {
        $text = is_string($text) ? trim($text) : '';
        if ($text === '') {
            return null;
        }

        $sourceLocale = $this->normalizeLocale($sourceLocale);
        $viewerLocale = $this->normalizeLocale($viewerLocale);
        $sourceHash = $this->hash($text);

        $translation = ContentTranslation::query()
            ->where('translatable_type', $model->getMorphClass())
            ->where('translatable_id', $model->getKey())
            ->where('field', $field)
            ->first();

        if ($viewerLocale !== $sourceLocale) {
            $this->ensureTranslationRequested($model, $field, $sourceLocale, $viewerLocale, $sourceHash, $text, $translation);
            $translation?->refresh();
        }

        $translated = null;
        if (
            $viewerLocale !== $sourceLocale
            && $translation instanceof ContentTranslation
            && $translation->source_hash === $sourceHash
        ) {
            // Stored texts always belong to source_hash, so they stay readable
            // while another language is still pending or has failed.
            $candidate = $translation->getTranslation('text', $viewerLocale, false);
            $translated = is_string($candidate) && trim($candidate) !== '' ? $candidate : null;
        }

        $status = $viewerLocale === $sourceLocale
            ? 'original'
            : ($translation instanceof ContentTranslation && $translation->source_hash === $sourceHash
                ? $translation->status
                : ContentTranslation::STATUS_PENDING);

        $result = [
            'original' => $text,
            'original_locale' => $sourceLocale,
            'viewer_locale' => $viewerLocale,
            'translated' => $translated,
            'status' => $translated !== null ? ContentTranslation::STATUS_TRANSLATED : $status,
            'is_translated' => $translated !== null,
        ];

        if ($translation instanceof ContentTranslation && app()->environment('local')) {
            $responseMeta = Cache::get("translation-debug-meta:{$translation->id}");
            if (is_array($responseMeta) && $responseMeta !== []) {
                $result['response_meta'] = $responseMeta;
            }
        }

        return $result;
    }

    /**
     * Adds to the stored languages: setTranslations() merges.
     *
     * @param  array<string, string>  $translations
     * @param  array<string, mixed>|null  $responseMeta
     */
    public function markTranslated(ContentTranslation $translation, array $translations, ?array $responseMeta = null): void
    {
        $translation->setTranslations('text', $translations);
        $translation->status = ContentTranslation::STATUS_TRANSLATED;
        $translation->error = null;
        $translation->translated_at = now();
        $translation->save();

        if ($responseMeta !== null && $responseMeta !== [] && app()->environment('local')) {
            Cache::put(
                "translation-debug-meta:{$translation->id}",
                $responseMeta,
                now()->addHour(),
            );
        }
    }

    /**
     * Stores a finished request only if its text is still the current one. The
     * row stays locked from the check to the save, so an edit cannot slip in
     * between and end up with a translation of the old text.
     *
     * @param  array{success: bool, translations: array<string, string>, error: ?string, meta: ?array<string, mixed>}  $result
     */
    public function storeResult(int $translationId, string $sourceHash, array $result): void
    {
        DB::transaction(function () use ($translationId, $sourceHash, $result): void {
            $translation = ContentTranslation::query()->lockForUpdate()->find($translationId);
            if (! $translation instanceof ContentTranslation || $translation->source_hash !== $sourceHash) {
                return;
            }

            if ($result['success']) {
                $this->markTranslated($translation, $result['translations'], $result['meta']);
            } else {
                $this->markFailed($translation, $result['error'] ?? 'Translation failed.');
            }
        });
    }

    public function markFailed(ContentTranslation $translation, string $error): void
    {
        $translation->update([
            'status' => ContentTranslation::STATUS_FAILED,
            'error' => mb_substr($error, 0, 4000),
        ]);
    }

    public function hash(string $text): string
    {
        return hash('sha256', $text);
    }

    public function retry(ContentTranslation $translation): bool
    {
        if (
            $translation->status !== ContentTranslation::STATUS_FAILED
            && ! $this->isStale($translation)
        ) {
            return false;
        }

        $source = $this->sourceModel($translation);
        if ($source === null) {
            return false;
        }

        $text = $source->getAttribute($translation->field);
        if (! is_string($text) || trim($text) === '') {
            return false;
        }

        $sourceHash = $this->hash($text);

        $translation->update([
            'source_hash' => $sourceHash,
            'text' => $translation->source_hash === $sourceHash ? $translation->getTranslations('text') : [],
            'status' => ContentTranslation::STATUS_PENDING,
            'error' => null,
            'translated_at' => null,
        ]);

        TranslateContentField::dispatch($translation->id, $text);

        return true;
    }

    public function isStale(ContentTranslation $translation): bool
    {
        $source = $this->sourceModel($translation);
        if ($source === null) {
            return true;
        }

        $text = $source->getAttribute($translation->field);

        return ! is_string($text)
            || trim($text) === ''
            || ! hash_equals($translation->source_hash, $this->hash($text));
    }

    private function sourceModel(ContentTranslation $translation): ?Model
    {
        $source = $translation->relationLoaded('translatable')
            ? $translation->getRelation('translatable')
            : $translation->translatable()->first();

        return $source instanceof Model ? $source : null;
    }

    /**
     * @return list<string>
     */
    public function targetLocales(string $sourceLocale): array
    {
        $sourceLocale = $this->normalizeLocale($sourceLocale);
        $supported = config('locales.supported', ['en']);
        if (! is_array($supported)) {
            $supported = ['en'];
        }

        return array_values(array_filter(
            $supported,
            fn (mixed $locale): bool => is_string($locale) && $locale !== '' && $locale !== $sourceLocale,
        ));
    }

    /**
     * Languages the app supports that this row has no text for, which is also
     * how existing rows pick up a language added later.
     *
     * @return list<string>
     */
    public function missingLocales(ContentTranslation $translation): array
    {
        return array_values(array_diff(
            $this->targetLocales($translation->source_locale),
            array_keys(array_filter($translation->getTranslations('text'))),
        ));
    }

    private function normalizeLocale(?string $locale): string
    {
        $locale = strtolower((string) $locale);
        $locale = explode('-', $locale)[0] ?: 'en';
        $supported = config('locales.supported', ['en']);

        return is_array($supported) && in_array($locale, $supported, true) ? $locale : 'en';
    }

    private function ensureTranslationRequested(
        Model $model,
        string $field,
        string $sourceLocale,
        string $viewerLocale,
        string $sourceHash,
        string $text,
        ?ContentTranslation $existing,
    ): void {
        if (! $this->needsRequest($existing, $sourceHash, $viewerLocale)) {
            return;
        }

        $translation = DB::transaction(function () use ($model, $field, $sourceLocale, $viewerLocale, $sourceHash): ?ContentTranslation {
            $key = [
                'translatable_type' => $model->getMorphClass(),
                'translatable_id' => $model->getKey(),
                'field' => $field,
            ];

            // A slow request may still hold the text from before an edit, and must
            // not replace what is stored for the newer text. This locks the source
            // row, because there may be no translation row to lock yet.
            if (! $this->lockCurrentText($model, $field, $sourceHash)) {
                return null;
            }

            // A job may have stored a result since the caller read the row.
            $locked = ContentTranslation::query()->where($key)->lockForUpdate()->first();
            if (! $this->needsRequest($locked, $sourceHash, $viewerLocale)) {
                return null;
            }

            /** @var ContentTranslation $translation */
            $translation = ContentTranslation::query()->updateOrCreate($key, [
                'source_locale' => $sourceLocale,
                'source_hash' => $sourceHash,
                'text' => $locked?->source_hash === $sourceHash ? $locked->getTranslations('text') : [],
                'status' => ContentTranslation::STATUS_PENDING,
                'error' => null,
                'translated_at' => null,
            ]);

            return $translation;
        });

        if ($translation instanceof ContentTranslation) {
            TranslateContentField::dispatch($translation->id, $text);
        }
    }

    private function lockCurrentText(Model $model, string $field, string $sourceHash): bool
    {
        $text = $model->newQueryWithoutScopes()->whereKey($model->getKey())->lockForUpdate()->value($field);

        return is_string($text) && hash_equals($this->hash(trim($text)), $sourceHash);
    }

    private function needsRequest(?ContentTranslation $translation, string $sourceHash, string $viewerLocale): bool
    {
        if ($translation === null || $translation->source_hash !== $sourceHash) {
            return true;
        }

        return $translation->status !== ContentTranslation::STATUS_PENDING
            && trim($translation->getTranslations('text')[$viewerLocale] ?? '') === '';
    }
}
