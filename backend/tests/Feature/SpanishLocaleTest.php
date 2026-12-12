<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Category;
use App\Models\City;
use App\Models\PetType;
use Database\Seeders\CategorySeeder;
use Database\Seeders\CitySeeder;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class SpanishLocaleTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function public_pages_serve_spanish_at_their_own_url(): void
    {
        $this->get('/es/requests', ['Accept-Language' => 'en'])
            ->assertOk()
            ->assertSee('Mascotas que buscan hogar')
            ->assertSee('content="es_LA"', false)
            ->assertSee('hreflang="es"', false);
    }

    #[Test]
    public function a_regional_spanish_browser_gets_spanish_terms(): void
    {
        $content = $this->getJson('/api/legal/placement-terms', ['Accept-Language' => 'es-MX'])
            ->assertOk()
            ->json('data.content');

        $this->assertStringContainsString('Términos y condiciones', $content);
    }

    #[Test]
    public function the_migration_restores_every_seeded_spanish_name(): void
    {
        $this->seed([PetTypeSeeder::class, CategorySeeder::class, CitySeeder::class]);
        $tables = ['pet_types', 'categories', 'cities'];
        $read = fn (): array => array_map(
            fn (string $table): array => DB::table($table)->orderBy('id')->selectRaw("id, name->>'es' AS es")->pluck('es', 'id')->all(),
            $tables,
        );
        $seeded = $read();

        foreach ($tables as $table) {
            DB::update("UPDATE {$table} SET name = name - 'es'");
        }
        $this->migrateSpanishNames();

        $this->assertSame($seeded, $read());
        $this->assertSame(0, DB::table('pet_types')->whereRaw("name->>'es' IS NULL")->count());
    }

    #[Test]
    public function the_migration_keeps_names_edited_by_admins(): void
    {
        $this->seed([PetTypeSeeder::class, CategorySeeder::class, CitySeeder::class]);
        DB::update("UPDATE cities SET name = name - 'es'");
        DB::update("UPDATE categories SET name = name - 'es'");
        DB::table('categories')->where('slug', 'siamese')->update(['name' => json_encode(['en' => 'Siamese cat'])]);
        // Raw writes, because setTranslations() would merge with the seeded names.
        DB::table('pet_types')->where('slug', 'cat')->update(['name' => json_encode(['en' => 'Cat', 'es' => 'Michi', 'vi' => 'Edited'])]);
        DB::table('pet_types')->where('slug', 'dog')->update(['name' => json_encode(['en' => 'Dog', 'vi' => 'Edited'])]);

        $this->migrateSpanishNames();

        $this->assertEquals(['en' => 'Cat', 'es' => 'Michi', 'vi' => 'Edited'], PetType::query()->where('slug', 'cat')->firstOrFail()->getTranslations('name'));
        $this->assertEquals(['en' => 'Dog', 'es' => 'Perro', 'vi' => 'Edited'], PetType::query()->where('slug', 'dog')->firstOrFail()->getTranslations('name'));
        $this->assertSame('Sevilla', City::query()->where('name->en', 'Seville')->firstOrFail()->getTranslation('name', 'es'));
        $this->assertEquals(['en' => 'Siamese cat', 'es' => 'Siamés'], Category::query()->where('slug', 'siamese')->firstOrFail()->getTranslations('name'));
        $this->assertSame('Persa', Category::query()->where('name->en', 'Persian')->firstOrFail()->getTranslation('name', 'es'));
    }

    private function migrateSpanishNames(): void
    {
        (require database_path('migrations/2026_12_12_100000_add_spanish_reference_names.php'))->up();
    }
}
