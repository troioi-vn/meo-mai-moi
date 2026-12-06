<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\Seo\SpaRouteMatcher;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class SpaRouteMatcherTest extends TestCase
{
    /** @return array<string, array{string, bool}> */
    public static function paths(): array
    {
        return [
            'root' => ['/', true],
            'static page' => ['/notifications', true],
            'trailing slash' => ['/notifications/', true],
            'case-sensitive like the Laravel routes' => ['/Notifications', false],
            'case variant of a public detail' => ['/Requests/999999', false],
            'percent-encoded id' => ['/habits/%31', true],
            'encoded slash stays inside its segment' => ['/habits/1%2F2', false],
            'id at the 18-digit cap' => ['/habits/'.str_repeat('9', 18), true],
            'id past the cap' => ['/habits/'.str_repeat('9', 19), false],
            'one param' => ['/habits/12', true],
            'param then static' => ['/habits/12/edit', true],
            'splat with nothing after it' => ['/settings', true],
            'splat with a deep tail' => ['/settings/account/security', true],
            'optional params absent' => ['/finance', true],
            'optional params present' => ['/finance/3/reports', true],
            'locale prefix' => ['/vi/settings', true],
            'locale prefix alone' => ['/uk', true],
            'unknown page' => ['/no-such-page', false],
            'unknown under a locale' => ['/vi/no-such-page', false],
            'unknown locale' => ['/fr/settings', false],
            'extra segment' => ['/habits/12/edit/more', false],
            'missing required param' => ['/litters', false],
            'too many optional params' => ['/finance/3/reports/extra', false],
            'static file that does not exist' => ['/storage/missing.jpg', false],
            'non-numeric id' => ['/requests/not-an-id', false],
            'non-numeric id on a public pet' => ['/pets/abc/view', false],
            'non-numeric named id' => ['/groups/abc', false],
            'non-numeric optional id' => ['/finance/abc/reports', false],
            'non-id params take any segment' => ['/invite/a1B2-c3', true],
            'interior empty segment' => ['/habits//12/edit', false],
            'interior empty segment after a locale' => ['/vi/habits//12', false],
            'locale prefix with trailing slash' => ['/vi/', true],
        ];
    }

    #[Test]
    #[DataProvider('paths')]
    public function it_knows_which_paths_the_react_app_renders(string $path, bool $expected): void
    {
        $this->assertSame($expected, app(SpaRouteMatcher::class)->matches($path));
    }

    #[Test]
    public function the_catch_all_answers_404_for_an_unknown_path_and_200_for_an_app_page(): void
    {
        config(['app.frontend_url' => 'http://localhost']);

        $this->get('/no-such-page')->assertNotFound()->assertSee('<div id="root"></div>', false);
        $this->get('/habits/12')->assertOk()->assertSee('<div id="root"></div>', false);
        $this->get('/requests/not-an-id')->assertNotFound();
        $this->get('/helpers/not-an-id')->assertNotFound();
        $this->get('/Requests/999999')->assertNotFound();

        foreach (['/requests/', '/helpers/', '/pets/'] as $prefix) {
            $suffix = $prefix === '/pets/' ? '/view' : '';
            $this->get($prefix.str_repeat('9', 18).$suffix)->assertNotFound();
            $this->get($prefix.str_repeat('9', 30).$suffix)->assertNotFound();
        }
    }
}
