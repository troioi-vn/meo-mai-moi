<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Enums\PlacementRequestType;
use App\Models\City;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PlacementQuestion;
use App\Models\PlacementRequest;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Lang;

/**
 * Head metadata for the public SPA shell routes.
 *
 * Every public page used to serve the same hardcoded "Meo Mai Moi" title, which
 * is what search results showed and what a shared link previewed as. The React
 * app still renders these pages; this only fills the head a crawler reads
 * before any JavaScript runs.
 *
 * Callers pass the canonical URL rather than letting this reach for the current
 * request, so the output is a pure function of its arguments.
 *
 * @phpstan-type ShellMeta array{ogTitle: string, ogDescription: string, ogType: string, ogImage: string|null, ogImageAlt: string|null, ogUrl: string, canonicalUrl: string, jsonLd: array<string, mixed>|null, alternates: array<string, string>}
 */
final class ShellMetaService
{
    public function __construct(private readonly LocaleUrlService $localeUrls) {}

    /**
     * Link previews truncate around here, and so does Google.
     */
    private const DESCRIPTION_LIMIT = 160;

    /**
     * @return ShellMeta
     */
    public function forLanding(string $url, string $logo, bool $domainHome): array
    {
        $organization = [
            '@type' => 'Organization',
            'name' => 'Meo Mai Moi',
            'url' => $url,
            'description' => __('messages.seo.landing.description'),
            'logo' => $logo,
        ];

        return $this->meta(
            title: __('messages.seo.landing.title'),
            description: __('messages.seo.landing.description'),
            url: $url,
            jsonLd: ['@context' => 'https://schema.org'] + ($domainHome ? [
                '@graph' => [
                    $organization,
                    ['@type' => 'WebSite', 'name' => 'Meo Mai Moi', 'url' => $url],
                ],
            ] : $organization),
        );
    }

    /**
     * @return ShellMeta
     */
    public function forPlacementIndex(string $url): array
    {
        return $this->meta(
            title: __('messages.seo.placements.title'),
            description: __('messages.seo.placements.description'),
            url: $url,
        );
    }

    /**
     * @return ShellMeta
     */
    public function forHelperIndex(string $url): array
    {
        return $this->meta(
            title: __('messages.seo.helpers.title'),
            description: __('messages.seo.helpers.description'),
            url: $url,
        );
    }

    /**
     * @return ShellMeta
     */
    public function forHelperProfile(HelperProfile $profile, string $url): array
    {
        return $this->meta(
            title: $this->helperProfileTitle($profile),
            description: $this->shorten($profile->experience)
                ?? __('messages.seo.helper_profile.description'),
            url: $url,
            type: 'profile',
        );
    }

    public function helperProfileTitle(HelperProfile $profile): string
    {
        $location = $this->location($profile->city, $profile->country);

        return $location === null
            ? __('messages.seo.helper_profile.title_without_location')
            : __('messages.seo.helper_profile.title', ['location' => $location]);
    }

    /**
     * @return ShellMeta
     */
    public function forPublicPet(Pet $pet, string $url): array
    {
        $location = $this->location($pet->city, $pet->country);

        return $this->meta(
            title: $location === null
                ? __('messages.seo.pet.title', ['name' => $pet->name])
                : __('messages.seo.pet.title_with_location', ['name' => $pet->name, 'location' => $location]),
            description: $this->shorten($pet->description)
                ?? __('messages.seo.pet.description', ['name' => $pet->name]),
            url: $url,
            type: 'article',
            image: $pet->photo_url,
            imageAlt: __('messages.seo.pet.photo_alt', ['name' => $pet->name]),
        );
    }

    /**
     * Published Q&A becomes FAQPage structured data. The rescue side wrote both
     * halves of every pair here, so this describes real content rather than
     * decorating the page with markup nobody can see.
     *
     * @param  Collection<int, PlacementQuestion>  $publishedQuestions
     * @return ShellMeta
     */
    public function forPlacementRequest(
        PlacementRequest $placementRequest,
        Pet $pet,
        string $url,
        Collection $publishedQuestions,
    ): array {
        $answered = $publishedQuestions
            ->filter(fn (PlacementQuestion $question): bool => $question->isAnswered())
            ->values();

        return $this->meta(
            title: $this->placementTitle($pet, $placementRequest->request_type),
            description: $this->shorten($placementRequest->notes)
                ?? $this->placementFallbackDescription($pet),
            url: $url,
            type: 'article',
            image: $pet->photo_url,
            imageAlt: __('messages.seo.pet.photo_alt', ['name' => $pet->name]),
            jsonLd: $answered->isEmpty() ? null : [
                '@context' => 'https://schema.org',
                '@type' => 'FAQPage',
                'mainEntity' => $answered->map(fn (PlacementQuestion $question): array => [
                    '@type' => 'Question',
                    'name' => $this->shorten($question->question) ?? '',
                    'acceptedAnswer' => [
                        '@type' => 'Answer',
                        'text' => $this->flatten((string) $question->answer),
                    ],
                ])->all(),
            ],
        );
    }

    /**
     * "Mây the cat needs a home in Nha Trang" rather than "Mây needs a home".
     * The species and the city are what people search for; a name alone could
     * be anything. Without a city to name, the shorter title stands.
     *
     * Reads the pet's `city` and `petType` relations, loading them if needed.
     */
    public function placementTitle(Pet $pet, PlacementRequestType $type): string
    {
        $key = match ($type) {
            PlacementRequestType::PERMANENT => 'permanent',
            PlacementRequestType::PET_SITTING => 'pet_sitting',
            default => 'foster',
        };

        $place = $this->speciesAndCity($pet);

        return $place === null
            ? __("messages.placement.og.{$key}", ['name' => $pet->name])
            : __("messages.placement.og.{$key}_in_city", ['name' => $pet->name] + $place);
    }

    /**
     * Said instead of the owner's notes when there are none.
     */
    private function placementFallbackDescription(Pet $pet): string
    {
        $name = $pet->name;
        $species = $this->placementSpecies($pet);
        $city = $this->placementCity($pet);

        return match (true) {
            $species !== null && $city !== null => __('messages.placement.og.fallback_in_city', compact('name', 'species', 'city')),
            $species !== null => __('messages.placement.og.fallback_with_species', compact('name', 'species')),
            $city !== null => __('messages.placement.og.fallback_with_city', compact('name', 'city')),
            default => __('messages.placement.og.fallback_with_name', compact('name')),
        };
    }

    /**
     * @return ShellMeta
     */
    public function forCityListings(CityListings $listings, string $url): array
    {
        $counts = [];
        foreach (['adoptions', 'fosters', 'sitting'] as $purpose) {
            if ($listings->{$purpose} > 0) {
                $counts[] = __("messages.seo.city.{$purpose}", ['count' => $listings->{$purpose}]);
            }
        }

        return $this->meta(
            title: $this->cityListingsTitle($listings),
            description: __('messages.seo.city.'.($counts === [] ? 'empty' : 'description'), [
                'city' => $this->cityName($listings->city),
                'counts' => implode(' · ', $counts),
            ]),
            url: $url,
        );
    }

    public function cityListingsTitle(CityListings $listings): string
    {
        $city = $this->cityName($listings->city);
        if ($listings->fosters > 0 || $listings->sitting > 0) {
            $key = match (true) {
                $listings->adoptions > 0 || ($listings->fosters > 0 && $listings->sitting > 0) => 'mixed',
                $listings->fosters > 0 => 'foster',
                default => 'pet_sitting',
            };

            return __("messages.seo.city.{$key}", ['city' => $city]);
        }

        $type = $listings->onlyPetType();
        $byType = "messages.seo.city.title_by_type.{$type}";

        if ($type !== null && Lang::has($byType)) {
            return __($byType, ['city' => $city]);
        }

        $species = $listings->petTypes[$type] ?? '';

        return $species !== ''
            ? __('messages.seo.city.title_with_species', ['city' => $city, 'species' => $species])
            : __('messages.seo.city.title', ['city' => $city]);
    }

    /**
     * The species, lowercased for mid-sentence use, and the city in the
     * current language. Null when either is missing.
     *
     * @return array{species: string, city: string}|null
     */
    private function speciesAndCity(Pet $pet): ?array
    {
        $species = $this->placementSpecies($pet);
        $city = $this->placementCity($pet);

        return $species !== null && $city !== null ? compact('species', 'city') : null;
    }

    private function placementSpecies(Pet $pet): ?string
    {
        $species = trim($pet->getRelationValue('petType')->name ?? '');

        return $species !== '' ? mb_strtolower($species) : null;
    }

    private function placementCity(Pet $pet): ?string
    {
        $city = $pet->city_id === null ? null : $pet->getRelationValue('city');

        return $city instanceof City && $city->isApproved() ? ($this->cityName($city) ?: null) : null;
    }

    private function cityName(City $city): string
    {
        return is_string($city->name) ? trim($city->name) : '';
    }

    /**
     * @param  array<string, mixed>|null  $jsonLd
     * @return ShellMeta
     */
    private function meta(
        string $title,
        string $description,
        string $url,
        string $type = 'website',
        ?string $image = null,
        ?string $imageAlt = null,
        ?array $jsonLd = null,
    ): array {
        return [
            'ogTitle' => $title,
            'ogDescription' => $description,
            'ogType' => $type,
            'ogImage' => $image,
            'ogImageAlt' => $imageAlt,
            'ogUrl' => $url,
            'canonicalUrl' => $url,
            'jsonLd' => $jsonLd,
            // Same page, every language. Derived from the URL the caller passed
            // so this stays a pure function of its arguments.
            'alternates' => $this->localeUrls->alternates($url),
        ];
    }

    /**
     * "Hanoi, VN", or whichever half of it the record actually has.
     *
     * Both models carry a free-text `city` column and a `city()` relation under
     * the same name, so what this receives depends on whether the relation was
     * eager-loaded. PlacementRequestResource copes with the same pair.
     */
    private function location(City|string|null $city, ?string $country): ?string
    {
        $cityName = match (true) {
            is_string($city) => $city,
            $city instanceof City => is_string($city->name) ? $city->name : null,
            default => null,
        };

        $parts = array_values(array_filter(
            [$cityName, $country],
            fn (?string $part): bool => $part !== null && trim($part) !== '',
        ));

        return $parts === [] ? null : implode(', ', array_map('trim', $parts));
    }

    /**
     * Flatten to one line and clip to preview length, or null when there is
     * nothing to say, so callers can fall back to a translated default.
     */
    private function shorten(?string $text): ?string
    {
        if ($text === null) {
            return null;
        }

        $flattened = $this->flatten($text);

        if ($flattened === '') {
            return null;
        }

        return mb_strimwidth($flattened, 0, self::DESCRIPTION_LIMIT, '...');
    }

    /**
     * Newlines break some crawlers' attribute parsing.
     */
    private function flatten(string $text): string
    {
        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }
}
