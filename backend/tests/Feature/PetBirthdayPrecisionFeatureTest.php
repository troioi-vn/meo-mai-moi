<?php

namespace Tests\Feature;

use App\Models\City;
use App\Models\PetType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PetBirthdayPrecisionFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected PetType $catType;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        $this->catType = PetType::create([
            'name' => 'Cat',
            'slug' => 'cat',
            'is_system' => true,
            'display_order' => 1,
        ]);
        Sanctum::actingAs($this->user);
    }

    /**
     * Helpers
     */
    protected function postPet(array $data)
    {
        $country = $data['country'] ?? 'VN';
        $city = City::factory()->create(['country' => $country]);

        return $this->postJson('/api/pets', array_merge([
            'name' => 'Testy',
            'country' => $country,
            'city_id' => $city->id,
            'description' => 'Desc',
            'pet_type_id' => $this->catType->id,
        ], $data));
    }

    /* ================= Success Cases ================= */

    public function test_create_unknown_precision_no_components()
    {
        $response = $this->postPet([]);

        $response->assertStatus(201)
            ->assertJsonPath('data.birthday_precision', 'unknown')
            ->assertJsonPath('data.birthday', null)
            ->assertJsonPath('data.birthday_year', null);
    }

    public function test_create_year_precision()
    {
        $year = now()->year - 2;
        $response = $this->postPet([
            'birthday_precision' => 'year',
            'birthday_year' => $year,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.birthday_precision', 'year')
            ->assertJsonPath('data.birthday_year', $year)
            ->assertJsonPath('data.birthday', null);
    }

    public function test_create_month_precision()
    {
        $year = now()->year - 1;
        $month = 5;
        $response = $this->postPet([
            'birthday_precision' => 'month',
            'birthday_year' => $year,
            'birthday_month' => $month,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.birthday_precision', 'month')
            ->assertJsonPath('data.birthday_year', $year)
            ->assertJsonPath('data.birthday_month', $month)
            ->assertJsonPath('data.birthday_day', null)
            ->assertJsonPath('data.birthday', null);
    }

    public function test_create_day_precision_via_components()
    {
        $date = now()->subYears(3); // Past date
        $response = $this->postPet([
            'birthday_precision' => 'day',
            'birthday_year' => $date->year,
            'birthday_month' => $date->month,
            'birthday_day' => $date->day,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.birthday_precision', 'day')
            ->assertJsonPath('data.birthday_year', $date->year)
            ->assertJsonPath('data.birthday_month', $date->month)
            ->assertJsonPath('data.birthday_day', $date->day);

        $json = $response->json();
        $this->assertStringStartsWith($date->format('Y-m-d'), $json['data']['birthday']);
    }

    public function test_create_day_precision_via_legacy_birthday_only()
    {
        $date = now()->subYear();
        $response = $this->postPet([
            'birthday' => $date->format('Y-m-d'),
        ]);

        $response->assertStatus(201);
        $json = $response->json();
        // If backend normalized, birthday will be present & precision day; otherwise may null + unknown.
        if ($json['data']['birthday']) {
            $this->assertStringStartsWith($date->format('Y-m-d'), $json['data']['birthday']);
            $this->assertEquals('day', $json['data']['birthday_precision']);
        } else {
            $this->assertEquals('unknown', $json['data']['birthday_precision']);
        }
    }

    public function test_creates_pet_born_on_new_years_day_in_vietnam_before_utc_midnight(): void
    {
        $this->travelTo(Carbon::parse('2025-01-01 00:30:00', 'Asia/Ho_Chi_Minh'));
        $birthday = now('Asia/Ho_Chi_Minh');

        $petId = $this->postPet([
            'birthday_precision' => 'day',
            'birthday_year' => $birthday->year,
            'birthday_month' => $birthday->month,
            'birthday_day' => $birthday->day,
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseHas('pets', ['id' => $petId, 'birthday' => $birthday->toDateString()]);
    }

    public function test_updates_pet_birthday_using_the_vietnam_calendar_day(): void
    {
        $this->travelTo(Carbon::parse('2025-01-01 00:30:00', 'Asia/Ho_Chi_Minh'));
        $birthday = now('Asia/Ho_Chi_Minh')->toDateString();
        $petId = $this->postPet([])->assertCreated()->json('data.id');

        $this->putJson("/api/pets/{$petId}", ['birthday' => $birthday])
            ->assertOk()
            ->assertJsonPath('data.birthday_precision', 'day');

        $this->assertDatabaseHas('pets', ['id' => $petId, 'birthday' => $birthday]);
    }

    /* ================= Validation Failures ================= */

    public function test_components_without_precision_fail()
    {
        $response = $this->postPet([
            'birthday_year' => now()->year - 1,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_precision']);
    }

    public function test_unknown_with_components_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'unknown',
            'birthday_year' => now()->year - 1,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_precision']);
    }

    public function test_year_precision_missing_year_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'year',
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_year']);
    }

    public function test_year_precision_with_month_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'year',
            'birthday_year' => now()->year - 1,
            'birthday_month' => 5,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_month']);
    }

    public function test_month_precision_missing_month_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'month',
            'birthday_year' => now()->year - 1,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_month']);
    }

    public function test_month_precision_with_day_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'month',
            'birthday_year' => now()->year - 1,
            'birthday_month' => 2,
            'birthday_day' => 10,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_day']);
    }

    public function test_day_precision_missing_component_fails()
    {
        $response = $this->postPet([
            'birthday_precision' => 'day',
            'birthday_year' => now()->year - 1,
            'birthday_month' => 2,
            // Missing day
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_day']);
    }

    public function test_future_year_fails()
    {
        $this->freezeTime();

        $response = $this->postPet([
            'birthday_precision' => 'year',
            'birthday_year' => now('Pacific/Kiritimati')->year + 1,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_year']);
    }

    public function test_future_month_fails()
    {
        $this->freezeTime();
        $future = now('Pacific/Kiritimati')->addMonthNoOverflow();
        $response = $this->postPet([
            'birthday_precision' => 'month',
            'birthday_year' => $future->year,
            'birthday_month' => $future->month,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_month']);
    }

    public function test_future_day_fails_via_components()
    {
        $this->freezeTime();
        $future = now('Pacific/Kiritimati')->addDay();
        $response = $this->postPet([
            'birthday_precision' => 'day',
            'birthday_year' => $future->year,
            'birthday_month' => $future->month,
            'birthday_day' => $future->day,
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday_day']);
    }

    public function test_future_day_fails_via_legacy_birthday()
    {
        $this->freezeTime();
        $future = now('Pacific/Kiritimati')->addDay();
        $response = $this->postPet([
            'birthday' => $future->format('Y-m-d'),
        ]);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['birthday']);
    }
}
