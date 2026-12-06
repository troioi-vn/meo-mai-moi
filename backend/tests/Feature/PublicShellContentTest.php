<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\HelperProfileApprovalStatus;
use App\Enums\HelperProfileStatus;
use App\Enums\PetStatus;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Jobs\TranslateContentField;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PlacementQuestion;
use App\Models\PlacementRequest;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use DOMDocument;
use DOMXPath;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PublicShellContentTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.frontend_url' => 'http://localhost',
            'app.asset_url' => 'http://localhost',
            'app.disallow_robots' => false,
        ]);
        $this->seed(PetTypeSeeder::class);
    }

    public function test_landing_fallback_and_brand_metadata_follow_the_landing_routes(): void
    {
        $home = $this->get('/')->assertOk();
        $body = $this->document($home);
        $this->assertSame('Meo Mai Moi: rescue, rehoming and everyday pet care', $body->evaluate('string(//*[@id="root"]/main/h1)'));
        $this->assertStringContainsString('Find a home for a rescued pet', (string) $body->evaluate('string(//*[@id="root"]/main/p)'));

        $nodes = collect($this->jsonLd($body)['@graph'])->keyBy('@type');
        $this->assertSame('http://localhost/icon-512.png', $nodes['Organization']['logo']);
        $this->assertSame('http://localhost', $nodes['WebSite']['url']);

        $localized = $this->get('/vi', ['Accept-Language' => 'en'])->assertOk();
        $body = $this->document($localized);
        $this->assertSame('vi', $body->evaluate('string(/html/@lang)'));
        $this->assertSame(['/vi/requests', '/vi/helpers'], $this->fallbackLinks($body));
        $this->assertSame('Organization', $this->jsonLd($body)['@type']);
        $this->assertSame('http://localhost/icon-512.png', $this->jsonLd($body)['logo']);
        $this->assertBrandPreview($localized);
    }

    public function test_directories_link_to_at_most_fifty_eligible_records_in_update_order(): void
    {
        $listings = PlacementRequest::factory()->count(51)->create(['updated_at' => now()->subDay()]);
        $freshListing = PlacementRequest::factory()->create(['updated_at' => now()]);
        PlacementRequest::factory()->create(['status' => PlacementRequestStatus::FINALIZED]);
        $deletedPet = Pet::factory()->create();
        PlacementRequest::factory()->for($deletedPet)->create();
        $deletedPet->delete();

        $helpers = HelperProfile::factory()->count(51)->create([
            'status' => HelperProfileStatus::PUBLIC,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
            'updated_at' => now()->subDay(),
        ]);
        $freshHelper = HelperProfile::factory()->create([
            'status' => HelperProfileStatus::PUBLIC,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
        ]);
        HelperProfile::factory()->create([
            'status' => HelperProfileStatus::PRIVATE,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
        ]);
        HelperProfile::factory()->create([
            'status' => HelperProfileStatus::PUBLIC,
            'approval_status' => HelperProfileApprovalStatus::PENDING,
        ]);

        $requests = $this->get('/uk/requests')->assertOk();
        $directory = $this->document($requests);
        $this->assertSame(__('messages.seo.placements.title', [], 'uk'), $directory->evaluate('string(//*[@id="root"]/main/h1)'));
        $this->assertSame(__('messages.seo.placements.description', [], 'uk'), $directory->evaluate('string(//*[@id="root"]/main/p)'));
        $this->assertSame([
            "/uk/requests/{$freshListing->id}",
            ...$listings->reverse()->take(49)->map(fn (PlacementRequest $listing): string => "/uk/requests/{$listing->id}")->all(),
        ], $this->fallbackLinks($directory));
        $this->assertBrandPreview($requests);

        $response = $this->get('/ru/helpers')->assertOk();
        $directory = $this->document($response);
        $this->assertSame(__('messages.seo.helpers.title', [], 'ru'), $directory->evaluate('string(//*[@id="root"]/main/h1)'));
        $this->assertSame(__('messages.seo.helpers.description', [], 'ru'), $directory->evaluate('string(//*[@id="root"]/main/p)'));
        $this->assertSame([
            "/ru/helpers/{$freshHelper->id}",
            ...$helpers->reverse()->take(49)->map(fn (HelperProfile $helper): string => "/ru/helpers/{$helper->id}")->all(),
        ], $this->fallbackLinks($directory));
        $this->assertBrandPreview($response);
    }

    public function test_placement_fallback_displays_only_published_original_text_without_translation_jobs(): void
    {
        Bus::fake([TranslateContentField::class]);
        $listing = PlacementRequest::factory()->create([
            'request_type' => PlacementRequestType::PERMANENT,
            'notes' => 'Needs a <quiet> room.',
        ]);
        $questions = PlacementQuestion::factory()->for($listing->pet)->for($listing)->state([
            'asker_name' => 'Identity omitted from fallback',
            'asker_email' => 'private@example.test',
        ]);
        $questions->answered()->create(['question' => 'Can I adopt her?', 'answer' => '<em>Yes</em>']);
        $questions->published()->create(['question' => 'Does she like dogs?']);
        $questions->create(['question' => 'Pending question']);
        $questions->hidden()->create(['question' => 'Hidden question']);

        $response = $this->get("/vi/requests/{$listing->id}", ['Accept-Language' => 'en'])
            ->assertOk()
            ->assertDontSee('Pending question')
            ->assertDontSee('Hidden question')
            ->assertDontSee('Identity omitted from fallback')
            ->assertDontSee('private@example.test');
        $body = $this->document($response);
        $this->assertSame('Needs a <quiet> room.', $body->evaluate('string(//*[@id="root"]/main/p)'));
        $this->assertSame(0.0, $body->evaluate('count(//*[@id="root"]/main/p/quiet | //*[@id="root"]//dd/em)'));
        $this->assertSame('Can I adopt her?', $body->evaluate('string(//*[@id="root"]//dl/div[1]/dt)'));
        $this->assertSame('<em>Yes</em>', trim((string) $body->evaluate('string(//*[@id="root"]//dl/div[1]/dd)')));
        $this->assertSame('Does she like dogs?', $body->evaluate('string(//*[@id="root"]//dl/div[2]/dt)'));
        $this->assertSame('Chưa có câu trả lời', trim((string) $body->evaluate('string(//*[@id="root"]//dl/div[2]/dd)')));
        $this->assertSame(["/vi/pets/{$listing->pet_id}/view", '/vi/requests'], $this->fallbackLinks($body));
        $this->assertCount(1, $this->jsonLd($body)['mainEntity']);
        $this->assertBrandPreview($response);
        Bus::assertNotDispatched(TranslateContentField::class);
    }

    public function test_public_pet_photo_has_alt_text_and_public_helper_fallback_omits_identity_and_photo(): void
    {
        Storage::fake('public');
        $pet = Pet::factory()->create([
            'name' => 'Minnie',
            'status' => PetStatus::LOST,
            'city' => 'Hanoi',
            'country' => 'VN',
            'description' => 'Look near the station.',
        ]);
        $listing = PlacementRequest::factory()->for($pet)->create();
        $pet->addMedia(UploadedFile::fake()->image('pet.jpg'))->toMediaCollection('photos');

        $petPage = $this->get("/pets/{$pet->id}/view")->assertOk();
        $body = $this->document($petPage);
        $this->assertSame('Minnie in Hanoi, VN', $body->evaluate('string(//*[@id="root"]/main/h1)'));
        $this->assertSame('Look near the station.', $body->evaluate('string(//*[@id="root"]/main/p)'));
        $this->assertSame(['/requests'], $this->fallbackLinks($body));

        foreach ([$petPage, $this->get("/requests/{$listing->id}")->assertOk()] as $page) {
            $body = $this->document($page);
            $src = $body->evaluate('string(//*[@id="root"]/main/img/@src)');
            $this->assertStringContainsString('pet', (string) $src);
            $this->assertStringStartsWith('http', (string) $src);
            $this->assertSame($src, $body->evaluate('string(//meta[@property="og:image"]/@content)'));
            $this->assertSame('Photo of Minnie', $body->evaluate('string(//*[@id="root"]/main/img/@alt)'));
            $page->assertSee('<meta property="og:image:alt" content="Photo of Minnie">', false)
                ->assertSee('<meta name="twitter:card" content="summary_large_image">', false);
        }

        $profile = HelperProfile::factory()->for(User::factory()->state(['name' => 'Helper Display Name']))->create([
            'status' => HelperProfileStatus::PUBLIC,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
            'city' => 'Kyiv',
            'country' => 'UA',
            'experience' => 'I have fostered cats.',
        ]);
        $profile->addMedia(UploadedFile::fake()->image('helper.jpg'))->toMediaCollection('photos');

        $helper = $this->get("/helpers/{$profile->id}")->assertOk()->assertDontSee('Helper Display Name');
        $body = $this->document($helper);
        $this->assertSame('Someone in Kyiv, UA offering to help', $body->evaluate('string(//*[@id="root"]/main/h1)'));
        $this->assertSame('I have fostered cats.', $body->evaluate('string(//*[@id="root"]/main/p)'));
        $this->assertSame(['/helpers'], $this->fallbackLinks($body));
        $this->assertSame(0.0, $body->evaluate('count(//*[@id="root"]//img | //script[@type="application/ld+json"])'));
        $this->assertBrandPreview($helper);
    }

    public function test_unavailable_details_vary_by_actual_access_and_noindex_applies_in_production(): void
    {
        $this->app->instance('env', 'production');
        $owner = User::factory()->create();
        $pet = $this->createPetWithOwner($owner, ['name' => 'Private pet name', 'status' => PetStatus::ACTIVE]);
        $closed = PlacementRequest::factory()->for($pet)->create(['status' => PlacementRequestStatus::FINALIZED]);
        $deleted = PlacementRequest::factory()->for($pet)->create();
        $deleted->delete();
        $missingPet = Pet::factory()->for($owner, 'creator')->create();
        $orphan = PlacementRequest::factory()->for($missingPet)->create();
        $missingPet->delete();
        $profile = HelperProfile::factory()->for($owner)->create([
            'status' => HelperProfileStatus::PRIVATE,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
        ]);

        $this->get('/requests')->assertOk()->assertHeaderMissing('X-Robots-Tag');
        foreach ([
            "/requests/{$closed->id}",
            "/pets/{$pet->id}/view",
            "/helpers/{$profile->id}",
            '/requests/999999',
            '/pets/999999/view',
            '/helpers/999999',
        ] as $url) {
            $this->assertPlainShell($this->get($url)->assertNotFound());
        }

        $this->actingAs(User::factory()->create());
        $this->assertPlainShell($this->get("/uk/requests/{$closed->id}")->assertNotFound());
        $this->assertPlainShell($this->get("/ru/pets/{$pet->id}/view")->assertNotFound());

        $this->actingAs($owner);
        $this->assertPlainShell($this->get("/uk/requests/{$closed->id}")->assertOk());
        $this->assertPlainShell($this->get("/ru/pets/{$pet->id}/view")->assertOk());
        $this->assertPlainShell($this->get("/helpers/{$profile->id}")->assertNotFound());
        $this->assertPlainShell($this->get("/requests/{$deleted->id}")->assertNotFound());
        $this->assertPlainShell($this->get("/requests/{$orphan->id}")->assertNotFound());
        $this->assertPlainShell($this->get("/pets/{$missingPet->id}/view")->assertNotFound());
        $this->assertPlainShell($this->get('/no-such-page')->assertNotFound());
        $this->assertPlainShell($this->get('/vi/no-such-page')->assertNotFound());
        $this->assertPlainShell($this->get('/vi/settings')->assertOk());
    }

    private function document(TestResponse $response): DOMXPath
    {
        $document = new DOMDocument;
        $document->loadHTML((string) $response->getContent(), LIBXML_NOERROR | LIBXML_NOWARNING);

        return new DOMXPath($document);
    }

    /** @return list<string> */
    private function fallbackLinks(DOMXPath $document): array
    {
        $links = [];
        foreach ($document->query('//*[@id="root"]//a/@href') as $href) {
            $links[] = $href->nodeValue;
        }

        return $links;
    }

    /** @return array<string, mixed> */
    private function jsonLd(DOMXPath $document): array
    {
        return json_decode((string) $document->evaluate('string(//script[@type="application/ld+json"])'), true, flags: JSON_THROW_ON_ERROR);
    }

    private function assertBrandPreview(TestResponse $response): void
    {
        $response
            ->assertSee('<meta property="og:image" content="http://localhost/icon-512.png">', false)
            ->assertSee('<meta property="og:image:alt" content="Meo Mai Moi">', false)
            ->assertSee('<meta name="twitter:card" content="summary">', false);
    }

    private function assertPlainShell(TestResponse $response): void
    {
        $response->assertHeader('X-Robots-Tag', 'noindex')
            ->assertSee('<div id="root"></div>', false)
            ->assertSee('<script type="module"', false)
            ->assertDontSee('rel="canonical"', false)
            ->assertDontSee('hreflang=', false)
            ->assertDontSee('property="og:image"', false)
            ->assertDontSee('application/ld+json', false)
            ->assertDontSee('Private pet name', false);
    }
}
