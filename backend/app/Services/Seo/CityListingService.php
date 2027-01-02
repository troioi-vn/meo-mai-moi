<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Enums\PlacementRequestType;
use App\Models\City;
use App\Models\Pet;
use App\Models\PlacementRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Which cities get a public page of open listings, /requests/in/{country}/{slug}.
 *
 * People search for a pet near them ("cat Nha Trang", "nhận nuôi mèo Nha
 * Trang"), and a single listing rarely answers that. A city page does, and it
 * outlives each listing on it.
 *
 * Slugs are unique per country only, hence the country in the path. Only
 * approved cities qualify: an unreviewed city a user typed in is not a page we
 * want a search engine to read.
 */
final class CityListingService
{
    /**
     * Every approved city with at least one open listing, most listings first.
     *
     * @return Collection<int, CityListings>
     */
    public function all(): Collection
    {
        return $this->summarise($this->listedPets());
    }

    /**
     * @return Collection<int, CityListings>
     */
    public function indexable(): Collection
    {
        return $this->all()
            ->filter(fn (CityListings $listings): bool => $listings->indexable())
            ->values();
    }

    /**
     * The city behind a page URL, with however many listings it has, including
     * none: a page that empties out still renders, it just stops asking to be
     * indexed.
     */
    public function find(string $country, string $slug): ?CityListings
    {
        $city = City::query()
            ->where('country', strtoupper($country))
            ->where('slug', $slug)
            ->whereNotNull('approved_at')
            ->first();

        if ($city === null || ! $city->hasRoutableIdentifier()) {
            return null;
        }

        return $this->summarise($this->listedPets($city->id))->first()
            ?? new CityListings($city, 0, []);
    }

    /**
     * The page for a pet's city, when that city has one worth linking to.
     */
    public function forPet(Pet $pet): ?CityListings
    {
        if ($pet->city_id === null) {
            return null;
        }

        $listings = $this->summarise($this->listedPets($pet->city_id))->first();

        return $listings?->indexable() === true ? $listings : null;
    }

    /**
     * Pets, not listings: one pet with a foster and a permanent request open
     * at once is still one pet on the page.
     *
     * @return Collection<int, Pet>
     */
    private function listedPets(?int $cityId = null): Collection
    {
        return Pet::query()
            ->whereNotNull('city_id')
            ->when($cityId !== null, fn (Builder $query) => $query->where('city_id', $cityId))
            ->whereHas('placementRequests', fn (Builder $query) => $query->publiclyListed())
            ->whereHas('city', fn (Builder $query) => $query->whereNotNull('approved_at'))
            ->with([
                'city',
                'petType:id,slug,name',
                'placementRequests' => fn ($requests) => $requests->publiclyListed()->select('pet_id', 'request_type'),
            ])
            ->get(['id', 'city_id', 'pet_type_id']);
    }

    /**
     * @param  Collection<int, Pet>  $pets
     * @return Collection<int, CityListings>
     */
    private function summarise(Collection $pets): Collection
    {
        return $pets
            ->groupBy('city_id')
            ->map(function (Collection $group): CityListings {
                /** @var Pet $first */
                $first = $group->first();
                /** @var City $city */
                $city = $first->getRelation('city');

                $types = $group
                    ->pluck('petType')
                    ->filter()
                    ->mapWithKeys(fn ($type): array => [$type->slug => $type->name])
                    ->all();

                // Count requests by purpose, but keep the indexing threshold per pet.
                $counts = $group
                    ->flatMap(fn (Pet $pet) => $pet->placementRequests)
                    ->countBy(fn (PlacementRequest $request): string => $request->request_type->value);

                return new CityListings(
                    $city,
                    $group->count(),
                    $types,
                    adoptions: $counts->get(PlacementRequestType::PERMANENT->value, 0),
                    fosters: $counts->get(PlacementRequestType::FOSTER_FREE->value, 0)
                        + $counts->get(PlacementRequestType::FOSTER_PAID->value, 0),
                    sitting: $counts->get(PlacementRequestType::PET_SITTING->value, 0),
                );
            })
            ->filter(fn (CityListings $listings): bool => $listings->city->hasRoutableIdentifier())
            ->sortBy([
                fn (CityListings $a, CityListings $b): int => $b->petCount <=> $a->petCount,
                fn (CityListings $a, CityListings $b): int => $a->city->id <=> $b->city->id,
            ])
            ->values();
    }
}
