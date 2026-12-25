<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\Category;
use App\Models\Chat;
use App\Models\ChatMessage;
use App\Models\City;
use App\Models\Group;
use App\Models\Habit;
use App\Models\HelperProfile;
use App\Models\Ledger;
use App\Models\Litter;
use App\Models\NotificationTemplate;
use App\Models\Pet;
use App\Models\PlacementQuestion;
use App\Models\PlacementRequest;
use App\Models\TransferRequest;
use App\Policies\CategoryPolicy;
use App\Policies\ChatMessagePolicy;
use App\Policies\ChatPolicy;
use App\Policies\CityPolicy;
use App\Policies\GroupPolicy;
use App\Policies\HabitPolicy;
use App\Policies\HelperProfilePolicy;
use App\Policies\LedgerPolicy;
use App\Policies\LitterPolicy;
use App\Policies\NotificationTemplatePolicy;
use App\Policies\PetPolicy;
use App\Policies\PlacementQuestionPolicy;
use App\Policies\PlacementRequestPolicy;
use App\Policies\TransferRequestPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Gate;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        Category::class => CategoryPolicy::class,
        City::class => CityPolicy::class,
        HelperProfile::class => HelperProfilePolicy::class,
        Habit::class => HabitPolicy::class,
        TransferRequest::class => TransferRequestPolicy::class,
        PlacementRequest::class => PlacementRequestPolicy::class,
        PlacementQuestion::class => PlacementQuestionPolicy::class,
        Pet::class => PetPolicy::class,
        Litter::class => LitterPolicy::class,
        Group::class => GroupPolicy::class,
        Ledger::class => LedgerPolicy::class,
        Chat::class => ChatPolicy::class,
        ChatMessage::class => ChatMessagePolicy::class,
        NotificationTemplate::class => NotificationTemplatePolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        $this->registerPolicies();

        // Implicitly grant "super_admin" role all permissions
        // This is safe because Spatie Permission syncs them, but this Gate::before
        // callback ensures they pass checks even if permissions aren't explicitly assigned.
        Gate::before(function ($user, $ability, array $arguments = []) {
            $subject = $arguments[0] ?? null;

            // Main-app Group authorization is membership-based. Administrative
            // role shortcuts belong only to admin surfaces.
            if ($subject instanceof Group || $subject === Group::class || $subject instanceof Ledger || $subject === Ledger::class || $subject instanceof Litter || $subject === Litter::class) {
                return null;
            }

            // An applicant's contact details go to whoever handles the listing.
            if ($ability === 'viewResponderProfile') {
                return null;
            }

            return $user->hasRole('super_admin') ? true : null;
        });
    }
}
