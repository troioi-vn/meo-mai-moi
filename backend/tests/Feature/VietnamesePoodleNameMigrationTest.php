<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Category;
use App\Models\PetType;
use Database\Seeders\CategorySeeder;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VietnamesePoodleNameMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_replaces_only_the_wrong_vietnamese_name(): void
    {
        $this->seed([PetTypeSeeder::class, CategorySeeder::class]);
        $poodle = Category::where('slug', 'poodle')
            ->where('pet_type_id', PetType::where('slug', 'dog')->value('id'))
            ->firstOrFail();
        $this->assertSame('Poodle', $poodle->getTranslation('name', 'vi', false));

        $migration = require database_path('migrations/2026_12_12_090000_fix_vietnamese_poodle_name.php');

        $otherPetType = Category::factory()->create([
            'name' => ['en' => 'Poodle', 'vi' => 'Пудель'],
            'slug' => 'poodle',
            'pet_type_id' => PetType::where('slug', 'cat')->value('id'),
        ]);

        $poodle->setTranslation('name', 'vi', 'Пудель')->save();
        $migration->up();
        $this->assertSame('Пудель', $otherPetType->refresh()->getTranslation('name', 'vi', false));
        $poodle->refresh();
        $this->assertSame('Poodle', $poodle->getTranslation('name', 'vi', false));
        $this->assertSame('Пудель', $poodle->getTranslation('name', 'ru'));

        $poodle->setTranslation('name', 'vi', 'Chó Poodle')->save();
        $migration->up();
        $this->assertSame('Chó Poodle', $poodle->refresh()->getTranslation('name', 'vi', false));
    }
}
