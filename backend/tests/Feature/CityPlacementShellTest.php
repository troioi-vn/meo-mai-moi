<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Models\City;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\PlacementRequest;
use App\Models\User;
use App\Services\Seo\ShellDirectoryService;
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
    public function a_listing_without_notes_or_an_approved_city_describes_the_pet(): void
    {
        $listing = $this->listing('Mây', notes: null);

        $this->get("/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('Mây is a cat. Meet them on Meo Mai Moi and offer to help.', false);
    }

    #[Test]
    public function an_approved_city_without_listings_keeps_its_localized_title(): void
    {
        $this->app->instance('env', 'production');

        $this->get('/ru/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex')
            ->assertSee('<title>Питомцы в поиске дома — Нячанг</title>', false);

        $this->getJson('/api/placement-cities/vn/nha-trang', ['Accept-Language' => 'ru'])
            ->assertOk()
            ->assertJsonPath('data.city_id', $this->nhaTrang->id)
            ->assertJsonPath('data.title', 'Питомцы в поиске дома — Нячанг');

        $this->getJson('/api/placement-cities')->assertOk()->assertJsonPath('data', []);
    }

    #[Test]
    public function an_editor_slug_with_consecutive_hyphens_is_indexable(): void
    {
        $this->nhaTrang->update(['slug' => 'nha--trang']);
        $this->threeCatsInNhaTrang();
        $this->app->instance('env', 'production');

        $this->get('/sitemap.xml')->assertOk()->assertSee('/requests/in/vn/nha--trang', false);
        $this->get('/requests/in/vn/nha--trang')
            ->assertOk()
            ->assertHeaderMissing('X-Robots-Tag')
            ->assertSee('hreflang="x-default"', false);

        $this->getJson('/api/placement-cities/vn/nha--trang')->assertOk();
    }

    #[Test]
    public function a_city_page_names_another_species_if_all_pets_share_it(): void
    {
        $rabbit = PetType::factory()->create([
            'name' => ['en' => 'Rabbit'],
            'slug' => 'rabbit-for-placements',
            'placement_requests_allowed' => true,
        ]);
        $listing = $this->listing('Clover', $this->nhaTrang);
        Pet::query()->whereKey($listing->pet_id)->update(['pet_type_id' => $rabbit->id]);

        $this->get('/requests/in/vn/nha-trang')
            ->assertOk()
            ->assertSee('<title>Pets looking for a home in Nha Trang (Rabbit)</title>', false);

        $this->getJson('/api/placement-cities/vn/nha-trang')
            ->assertOk()
            ->assertJsonPath('data.title', 'Pets looking for a home in Nha Trang (Rabbit)');
    }

    #[Test]
    public function revoking_approval_removes_the_city_from_routes_and_listing_metadata(): void
    {
        $this->threeCatsInNhaTrang();
        $listing = PlacementRequest::query()->orderBy('id')->firstOrFail();
        $this->nhaTrang->update(['approved_at' => null]);

        $this->get('/requests/in/vn/nha-trang')->assertNotFound();
        $this->getJson('/api/placement-cities/vn/nha-trang')->assertNotFound();
        $this->getJson('/api/placement-cities')->assertOk()->assertJsonPath('data', []);
        $this->get("/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('<title>Mây needs a home</title>', false);

        $this->getJson("/api/placement-requests/{$listing->id}")
            ->assertOk()
            ->assertJsonPath('data.pet.city_name', null)
            ->assertJsonMissingPath('data.city_listing');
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
    public function city_descriptions_only_count_open_local_requests_in_each_language(): void
    {
        $this->threeCatsInNhaTrang();
        $this->listing('Elsewhere', City::factory()->create(), type: PlacementRequestType::PET_SITTING);
        $this->listing('Closed', $this->nhaTrang, type: PlacementRequestType::FOSTER_FREE)
            ->update(['status' => PlacementRequestStatus::CANCELLED]);

        foreach ([
            '' => 'Open requests in Nha Trang — Adoption: 3.',
            '/vi' => 'Tin đang mở ở Nha Trang — Nhận nuôi: 3.',
            '/es' => 'Solicitudes abiertas en Nha Trang — Adopción: 3.',
            '/ru' => 'Актуальные объявления (Нячанг) — Поиск постоянного дома: 3.',
            '/uk' => 'Актуальні оголошення (Нячанг) — Пошук постійного дому: 3.',
        ] as $prefix => $summary) {
            $this->get($prefix.'/requests/in/vn/nha-trang')
                ->assertOk()
                ->assertSee('<meta name="description" content="'.$summary, false)
                ->assertSee('<meta property="og:description" content="'.$summary, false)
                ->assertSeeText($summary)
                ->assertDontSeeText('Closed');
        }
    }

    #[Test]
    public function multiple_requests_count_separately_but_do_not_make_two_pets_indexable(): void
    {
        $this->app->instance('env', 'production');
        $first = $this->listing('Len', $this->nhaTrang, type: PlacementRequestType::FOSTER_FREE);
        $this->listing('Rin', $this->nhaTrang, type: PlacementRequestType::FOSTER_PAID);

        $this->get('/vi/requests/in/vn/nha-trang')
            ->assertSee('<title>Thú cưng cần nhà tạm ở Nha Trang</title>', false)
            ->assertSeeText('Chăm sóc tạm thời: 2.');

        PlacementRequest::factory()->create([
            'pet_id' => $first->pet_id,
            'user_id' => $first->user_id,
            'status' => PlacementRequestStatus::OPEN,
            'request_type' => PlacementRequestType::PET_SITTING,
        ]);

        $this->get('/requests/in/vn/nha-trang')
            ->assertHeader('X-Robots-Tag', 'noindex')
            ->assertSee('<title>Pets needing help in Nha Trang</title>', false)
            ->assertSeeText('Foster care: 2 · Pet sitting: 1.');
        $this->getJson('/api/placement-cities/vn/nha-trang')
            ->assertJsonPath('data.title', 'Pets needing help in Nha Trang');
    }

    #[Test]
    public function a_sitting_page_stops_advertising_care_when_the_last_request_closes(): void
    {
        $request = $this->listing('Len', $this->nhaTrang, type: PlacementRequestType::PET_SITTING);
        $this->get('/requests/in/vn/nha-trang')
            ->assertSee('<title>Pets needing a sitter in Nha Trang</title>', false)
            ->assertSeeText('Pet sitting: 1.');

        $request->update(['status' => PlacementRequestStatus::FULFILLED]);
        $this->get('/requests/in/vn/nha-trang')
            ->assertSeeText('There are no open requests in Nha Trang right now.')
            ->assertDontSeeText('Pet sitting: 1.');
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

        $this->getJson('/api/placement-cities')
            ->assertOk()
            ->assertJsonPath('data.0.path', '/requests/in/vn/nha-trang')
            ->assertJsonPath('data.0.title', 'Cats looking for a home in Nha Trang');

        $this->getJson("/api/placement-requests/{$listing->id}", ['Accept-Language' => 'vi'])
            ->assertOk()
            ->assertJsonPath('data.city_listing.path', '/requests/in/vn/nha-trang')
            ->assertJsonPath('data.city_listing.title', 'Nhận nuôi mèo ở Nha Trang');

        $this->get("/vi/requests/{$listing->id}")
            ->assertOk()
            ->assertSee('href="/vi/requests/in/vn/nha-trang"', false);
    }

    #[Test]
    public function cities_with_legacy_unroutable_identifiers_are_not_advertised(): void
    {
        $cities = [
            City::factory()->create(['slug' => 'invalid-country', 'country' => 'V1']),
            City::factory()->create(['slug' => 'invalid_slug', 'country' => 'VN']),
        ];

        foreach ($cities as $city) {
            $listing = $this->listing('Mây', $city);
            $this->listing('Len', $city);
            $this->listing('Rin', $city);

            $this->getJson("/api/placement-requests/{$listing->id}")
                ->assertOk()
                ->assertJsonMissingPath('data.city_listing');
        }

        $this->getJson('/api/placement-cities')->assertOk()->assertJsonPath('data', []);
        $this->get('/requests')->assertOk()->assertDontSee('href="/requests/in/', false);
        $this->get('/sitemap.xml')->assertOk()->assertDontSee('/requests/in/', false);
    }

    #[Test]
    public function the_directory_shell_caps_city_and_listing_links_together(): void
    {
        $this->threeCatsInNhaTrang();
        for ($i = 0; $i < ShellDirectoryService::LIMIT - 3; $i++) {
            $this->listing("Pet {$i}");
        }

        $this->get('/requests')->assertOk()->assertViewHas(
            'shellLinks',
            fn (array $links): bool => count($links) === ShellDirectoryService::LIMIT
                && $links[0]['href'] === '/requests/in/vn/nha-trang',
        );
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
