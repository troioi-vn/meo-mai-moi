<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Models\City;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use App\Services\Seo\SitemapService;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Species and city in listing titles, and the per-city listing pages.
 *
 * Someone searching "cat Nha Trang" should find these pages: "Mây needs a
 * home" says neither, and a single listing is rarely what ranks.
 */
class CityPlacementShellTest extends TestCase
{
    use RefreshDatabase;

    private City $nhaTrang;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(PetTypeSeeder::class);
        // A developer's .env may set DISALLOW_ROBOTS; the robots tests below
        // switch to production and must see only what this page decides.
        config(['app.frontend_url' => 'http://localhost', 'app.disallow_robots' => false]);
        app(SitemapService::class)->forget(frontend_url());

        $this->nhaTrang = City::factory()->create([
            'name' => ['en' => 'Nha Trang', 'vi' => 'Nha Trang', 'ru' => 'Нячанг', 'uk' => 'Нячанг'],
            'slug' => 'nha-trang',
            'country' => 'VN',
        ]);
    }

    private function listing(
        string $name,
        ?City $city = null,
        bool $dog = false,
        ?string $notes = 'A sweet, playful companion.',
        PlacementRequestType $type = PlacementRequestType::PERMANENT,
    ): PlacementRequest {
        $owner = User::factory()->create();
        $factory = Pet::factory();
        $pet = ($dog ? $factory->dog() : $factory->cat())->create([
            'created_by' => $owner->id,
            'name' => $name,
            'city_id' => $city?->id,
            'country' => $city !== null ? $city->country : 'VN',
        ]);

        return PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => $owner->id,
            'status' => PlacementRequestStatus::OPEN,
            'request_type' => $type,
            'notes' => $notes,
        ]);
    }

    private function threeCatsInNhaTrang(): void
    {
        foreach (['Mây', 'Len', 'Rin'] as $name) {
            $this->listing($name, $this->nhaTrang);
        }
    }

    #[Test]
    public function a_listing_title_names_the_species_and_the_city(): void
    {
        $listing = $this->listing('Mây', $this->nhaTrang);

        $this->get("/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('<title>Mây the cat needs a home in Nha Trang</title>', false);

        $this->get("/vi/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('<title>Bé mèo Mây ở Nha Trang đang cần một mái nhà</title>', false);

        $this->get("/ru/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('<title>Mây (кошка) ищет дом — Нячанг</title>', false);
    }

    #[Test]
    public function a_listing_without_a_city_keeps_the_short_title(): void
    {
        $listing = $this->listing('Mây');

        $this->get("/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('<title>Mây needs a home</title>', false);
    }

    #[Test]
    public function a_listing_without_notes_describes_itself_from_its_facts(): void
    {
        $listing = $this->listing('Mây', $this->nhaTrang, notes: null);

        $this->get("/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('Mây is a cat in Nha Trang. Meet them on Meo Mai Moi and offer to help.', false);
    }

    #[Test]
    public function a_city_with_enough_listings_gets_an_indexable_page(): void
    {
        $this->threeCatsInNhaTrang();
        $elsewhere = $this->listing('Tom', City::factory()->create(['country' => 'VN']));
        // Every other environment answers noindex to everything.
        $this->app->instance('env', 'production');

        $response = $this->get('/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertHeaderMissing('X-Robots-Tag')
            ->assertSee('<title>Cats looking for a home in Nha Trang</title>', false)
            ->assertSee('<link rel="canonical" href="http://localhost/requests/in/vn/nha-trang">', false)
            ->assertSee('Mây the cat needs a home in Nha Trang', false)
            ->assertDontSee("/requests/{$elsewhere->id}\"", false);

        $this->assertStringContainsString('href="/requests"', (string) $response->getContent());

        $this->get('/vi/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertSee('<title>Nhận nuôi mèo ở Nha Trang</title>', false);
    }

    #[Test]
    public function a_mixed_city_page_does_not_claim_one_species(): void
    {
        $this->threeCatsInNhaTrang();
        $this->listing('Rex', $this->nhaTrang, dog: true);

        $this->get('/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertSee('<title>Pets looking for a home in Nha Trang</title>', false);
    }

    #[Test]
    public function a_thin_city_page_asks_not_to_be_indexed(): void
    {
        $this->listing('Mây', $this->nhaTrang);
        $this->app->instance('env', 'production');

        $this->get('/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex');

        $this->get('/sitemap.xml')
            ->assertOk()
            ->assertDontSee('/requests/in/', false);
    }

    #[Test]
    public function unknown_and_unapproved_cities_are_not_found(): void
    {
        City::factory()->unapproved()->create(['slug' => 'pending-town', 'country' => 'VN']);

        $this->get('/requests/in/vn/atlantis')->assertNotFound();
        $this->get('/requests/in/vn/pending-town')->assertNotFound();
        // Slugs are unique per country only.
        $this->get('/requests/in/th/nha-trang')->assertNotFound();
    }

    #[Test]
    public function city_pages_are_listed_and_linked(): void
    {
        $this->threeCatsInNhaTrang();
        $listing = PlacementRequest::query()->firstOrFail();

        $this->get('/sitemap.xml')
            ->assertOk()
            ->assertSee('<loc>http://localhost/requests/in/vn/nha-trang</loc>', false)
            ->assertSee('<loc>http://localhost/vi/requests/in/vn/nha-trang</loc>', false);

        $this->get('/requests')
            ->assertOk()
            ->assertSee('href="/requests/in/vn/nha-trang"', false)
            ->assertSee('Cats looking for a home in Nha Trang', false);

        $this->get("/vi/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('href="/vi/requests/in/vn/nha-trang"', false);
    }

    #[Test]
    public function the_listing_api_names_the_city_in_the_viewers_language(): void
    {
        $listing = $this->listing('Mây', $this->nhaTrang);

        $this->getJson("/api/placement-requests/{$listing->id}", ['Accept-Language' => 'ru'])
            ->assertOk()
            ->assertJsonPath('data.pet.city_name', 'Нячанг');
    }
}
