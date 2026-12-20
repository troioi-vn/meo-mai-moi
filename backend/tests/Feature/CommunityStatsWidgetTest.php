<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Filament\Widgets\CommunityGrowthChart;
use App\Filament\Widgets\CommunityStatsWidget;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CommunityStatsWidgetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);
    }

    public function test_stats_count_recent_records_and_compare_with_previous_period(): void
    {
        $this->travelTo(now()->setTime(12, 0));

        Pet::factory()->count(2)->create(['created_at' => now()->subDays(5)]);
        // The pet factory makes owners; move them outside both windows.
        User::query()->update(['created_at' => now()->subDays(100)]);
        User::factory()->count(3)->create(['created_at' => now()->subDays(2)]);
        User::factory()->count(1)->create(['created_at' => now()->subDays(45)]);

        /** @var list<Stat> $stats */
        $stats = $this->invoke(new CommunityStatsWidget, 'getStats');

        $this->assertCount(3, $stats);
        [$users, $pets, $requests] = $stats;

        $this->assertSame('3', $users->getValue());
        $this->assertStringContainsString('+200% vs previous 30 days', (string) $users->getDescription());
        $this->assertSame('success', $users->getColor());
        $this->assertCount(CommunityStatsWidget::PERIOD_DAYS, $users->getChart());
        $this->assertSame(3.0, array_sum($users->getChart()));

        $this->assertSame('2', $pets->getValue());
        $this->assertStringContainsString('up from 0', (string) $pets->getDescription());

        $this->assertSame('0', $requests->getValue());
        $this->assertStringContainsString('same as before', (string) $requests->getDescription());
    }

    public function test_growth_chart_buckets_records_by_week(): void
    {
        $this->travelTo(now()->startOfWeek()->addDays(2)->setTime(12, 0));

        PlacementRequest::factory()->create(['created_at' => now()->subWeeks(3)]);
        // The request factory makes a pet; move it outside the chart.
        Pet::query()->update(['created_at' => now()->subWeeks(52)]);
        Pet::factory()->create(['created_at' => now()]);
        Pet::factory()->count(2)->create(['created_at' => now()->subWeek()]);

        $data = $this->invoke(new CommunityGrowthChart, 'getData');

        $this->assertCount(CommunityGrowthChart::WEEKS, $data['labels']);
        [, $pets, $requests] = $data['datasets'];

        $this->assertSame(1, $pets['data'][CommunityGrowthChart::WEEKS - 1]);
        $this->assertSame(2, $pets['data'][CommunityGrowthChart::WEEKS - 2]);
        $this->assertSame(1, $requests['data'][CommunityGrowthChart::WEEKS - 4]);
        $this->assertSame(1, array_sum($requests['data']));
    }

    private function invoke(object $widget, string $method): mixed
    {
        return (new \ReflectionMethod($widget, $method))->invoke($widget);
    }
}
