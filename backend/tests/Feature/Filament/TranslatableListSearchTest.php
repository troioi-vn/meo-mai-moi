<?php

declare(strict_types=1);

namespace Tests\Feature\Filament;

use App\Filament\Resources\CategoryResource\Pages\ListCategories;
use App\Filament\Resources\CityResource\Pages\ListCities;
use App\Filament\Resources\PetTypeResource\Pages\ListPetTypes;
use App\Models\Category;
use App\Models\City;
use App\Models\PetType;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use Database\Seeders\RolesAndPermissionsSeeder;
use Filament\Resources\Pages\ListRecords;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use PHPUnit\Framework\Attributes\DataProvider;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * The translatable plugin builds these searches with Filament's internal helpers, so a
 * Filament patch release can break them without touching our code.
 */
class TranslatableListSearchTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  class-string<ListRecords>  $page
     * @param  class-string<Model>  $model
     */
    #[DataProvider('translatedLists')]
    public function test_list_can_be_searched_by_translated_name(string $page, string $model, string $permission): void
    {
        $this->seed([RolesAndPermissionsSeeder::class, PetTypeSeeder::class]);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $admin->givePermissionTo(Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']));
        $this->actingAs($admin);

        $match = $model::factory()->create(['name' => ['en' => 'Qwerty', 'ru' => 'Залив Кверти']]);
        $other = $model::factory()->create(['name' => ['en' => 'Zzyzx', 'ru' => 'Пустыня Зизикс']]);

        Livewire::test($page)
            ->set('activeLocale', 'ru')
            ->searchTable('кверти')
            ->assertCanSeeTableRecords([$match])
            ->assertCanNotSeeTableRecords([$other])
            ->searchTable('Zzyzx')
            ->assertCanNotSeeTableRecords([$match, $other]);
    }

    /**
     * @return array<string, array{class-string<ListRecords>, class-string<Model>, string}>
     */
    public static function translatedLists(): array
    {
        return [
            'cities' => [ListCities::class, City::class, 'ViewAny:City'],
            'categories' => [ListCategories::class, Category::class, 'ViewAny:Category'],
            'pet types' => [ListPetTypes::class, PetType::class, 'view_any_pet::type'],
        ];
    }
}
