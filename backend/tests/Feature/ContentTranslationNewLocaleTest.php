<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Jobs\TranslateContentField;
use App\Models\ContentTranslation;
use App\Models\Pet;
use App\Services\Translation\ContentTranslationService;
use App\Services\Translation\TranslationService;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Mockery\MockInterface;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ContentTranslationNewLocaleTest extends TestCase
{
    use RefreshDatabase;

    private const TEXT = 'A friendly cat looking for a home.';

    private const STORED = ['vi' => 'Bản tiếng Việt', 'uk' => 'Українською', 'ru' => 'По-русски'];

    #[Test]
    public function a_spanish_reader_adds_spanish_without_touching_other_languages(): void
    {
        Queue::fake();
        [$pet, $translation] = $this->translatedPet();

        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'es'])
            ->assertOk()
            ->assertJsonPath('data.description_translation.status', 'pending')
            ->assertJsonPath('data.description_translation.translated', null);
        Queue::assertPushed(TranslateContentField::class, 1);

        // Readers of the stored languages must not notice the pending request.
        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'vi'])
            ->assertJsonPath('data.description_translation.status', 'translated')
            ->assertJsonPath('data.description_translation.translated', self::STORED['vi']);

        $this->mockTranslator(['success' => true, 'translations' => ['es' => 'Una gata cariñosa'], 'error' => null, 'meta' => []]);
        $this->runJob($translation);

        $this->assertEqualsCanonicalizing(
            [...self::STORED, 'es' => 'Una gata cariñosa'],
            $translation->fresh()->getTranslations('text'),
        );
        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'es'])
            ->assertJsonPath('data.description_translation.translated', 'Una gata cariñosa');
        Queue::assertPushed(TranslateContentField::class, 1);
    }

    #[Test]
    public function a_failed_spanish_request_keeps_the_stored_languages_readable(): void
    {
        Queue::fake();
        [$pet, $translation] = $this->translatedPet();
        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'es'])->assertOk();

        $this->mockTranslator(['success' => false, 'translations' => [], 'error' => 'Provider down', 'meta' => null]);
        $this->runJob($translation);

        $this->assertSame(ContentTranslation::STATUS_FAILED, $translation->fresh()->status);
        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'vi'])
            ->assertJsonPath('data.description_translation.translated', self::STORED['vi']);
    }

    #[Test]
    public function a_job_for_text_that_changed_meanwhile_stores_nothing(): void
    {
        Queue::fake();
        [, $translation] = $this->translatedPet();
        $translation->update(['source_hash' => hash('sha256', 'Edited text'), 'text' => [], 'status' => ContentTranslation::STATUS_PENDING]);

        $this->mock(TranslationService::class, function (MockInterface $mock): void {
            $mock->shouldNotReceive('translateToLocales');
        });
        $this->runJob($translation);

        $this->assertSame([], $translation->fresh()->getTranslations('text'));
        $this->assertSame(ContentTranslation::STATUS_PENDING, $translation->fresh()->status);
    }

    #[Test]
    public function an_edit_during_the_request_discards_the_old_result(): void
    {
        Queue::fake();
        [, $translation] = $this->translatedPet();

        $this->mock(TranslationService::class, function (MockInterface $mock) use ($translation): void {
            $mock->shouldReceive('translateToLocales')->once()->andReturnUsing(function () use ($translation): array {
                $translation->update(['source_hash' => hash('sha256', 'Edited text'), 'text' => [], 'status' => ContentTranslation::STATUS_PENDING]);

                return ['success' => true, 'translations' => ['es' => 'Texto viejo'], 'error' => null, 'meta' => []];
            });
        });
        $this->runJob($translation);

        $this->assertSame([], $translation->fresh()->getTranslations('text'));
        $this->assertSame(ContentTranslation::STATUS_PENDING, $translation->fresh()->status);
    }

    #[Test]
    public function a_slow_request_with_the_old_text_keeps_the_finished_translation(): void
    {
        Queue::fake();
        [$pet] = $this->translatedPet();
        $slowRequestPet = Pet::query()->findOrFail($pet->id);

        // While the slow request runs, the text is edited and translated again.
        $pet->update(['description' => 'Edited text']);
        $translation = ContentTranslation::query()->where('translatable_id', $pet->id)->sole();
        $translation->update(['source_hash' => hash('sha256', 'Edited text'), 'text' => []]);
        $translation->update(['text' => ['es' => 'Texto editado']]);

        $result = app(ContentTranslationService::class)->present($slowRequestPet, 'description', 'en', $slowRequestPet->description, 'es');

        $this->assertNull($result['translated'] ?? null);
        $this->assertSame(hash('sha256', 'Edited text'), $translation->fresh()->source_hash);
        $this->assertSame(['es' => 'Texto editado'], $translation->fresh()->getTranslations('text'));
        $this->assertSame(ContentTranslation::STATUS_TRANSLATED, $translation->fresh()->status);
        Queue::assertNotPushed(TranslateContentField::class);
    }

    #[Test]
    public function a_slow_request_with_the_old_text_creates_no_translation(): void
    {
        Queue::fake();
        $pet = Pet::factory()->create(['description' => self::TEXT, 'description_locale' => 'en']);
        $slowRequestPet = Pet::query()->findOrFail($pet->id);
        $pet->update(['description' => 'Edited text']);

        app(ContentTranslationService::class)->present($slowRequestPet, 'description', 'en', $slowRequestPet->description, 'es');

        $this->assertSame(0, ContentTranslation::query()->count());
        Queue::assertNotPushed(TranslateContentField::class);
    }

    #[Test]
    public function a_first_request_locks_the_text_before_it_looks_for_a_translation(): void
    {
        Queue::fake();
        $pet = Pet::factory()->create(['description' => self::TEXT, 'description_locale' => 'en']);
        $locks = [];
        DB::listen(function (QueryExecuted $query) use (&$locks): void {
            if (preg_match('/from "(\w+)".* for update$/', $query->sql, $match) === 1) {
                $locks[] = $match[1];
            }
        });

        app(ContentTranslationService::class)->present($pet, 'description', 'en', $pet->description, 'es');

        // With no translation row yet, only the lock on the pet keeps an edit out.
        $this->assertSame(['pets', 'content_translations'], array_slice($locks, 0, 2));
        Queue::assertPushed(TranslateContentField::class, 1);
    }

    #[Test]
    public function an_edit_still_replaces_the_translation_of_the_old_text(): void
    {
        Queue::fake();
        [$pet, $translation] = $this->translatedPet();
        $pet->update(['description' => 'Edited text']);

        $this->getJson("/api/pets/{$pet->id}/view", ['Accept-Language' => 'vi'])
            ->assertJsonPath('data.description_translation.translated', null);

        $this->assertSame(hash('sha256', 'Edited text'), $translation->fresh()->source_hash);
        $this->assertSame([], $translation->fresh()->getTranslations('text'));
        Queue::assertPushed(TranslateContentField::class, 1);
    }

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(PetTypeSeeder::class);
    }

    /** @return array{Pet, ContentTranslation} */
    private function translatedPet(): array
    {
        $pet = Pet::factory()->create([
            'status' => 'lost',
            'description' => self::TEXT,
            'description_locale' => 'en',
        ]);

        return [$pet, ContentTranslation::query()->create([
            'translatable_type' => $pet->getMorphClass(),
            'translatable_id' => $pet->id,
            'field' => 'description',
            'source_locale' => 'en',
            'source_hash' => hash('sha256', self::TEXT),
            'text' => self::STORED,
            'status' => ContentTranslation::STATUS_TRANSLATED,
            'translated_at' => now(),
        ])];
    }

    /** @param array<string, mixed> $result */
    private function mockTranslator(array $result): void
    {
        $this->mock(TranslationService::class, function (MockInterface $mock) use ($result): void {
            $mock->shouldReceive('translateToLocales')->once()->with(self::TEXT, 'en', ['es'])->andReturn($result);
        });
    }

    private function runJob(ContentTranslation $translation): void
    {
        (new TranslateContentField($translation->id, self::TEXT))
            ->handle(app(TranslationService::class), app(ContentTranslationService::class));
    }
}
