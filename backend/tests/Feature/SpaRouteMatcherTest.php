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
            'case-insensitive like React Router' => ['/Notifications', true],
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
    }
}
