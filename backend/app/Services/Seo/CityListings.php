<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Models\City;

/**
 * One city's open listings, as far as its public page needs to know.
 */
final readonly class CityListings
{
    /**
     * A city page with one or two pets on it is thin content: it says less than
     * the listings themselves and competes with them. Below this it still
     * renders for anyone who has the link, but asks not to be indexed and stays
     * out of the sitemap.
     */
    public const MIN_TO_INDEX = 3;

    /**
     * @param  array<string, string>  $petTypes  slugs mapped to localized names
     */
    public function __construct(
        public City $city,
        public int $petCount,
        public array $petTypes,
        public int $adoptions = 0,
        public int $fosters = 0,
        public int $sitting = 0,
    ) {}

    public function indexable(): bool
    {
        return $this->petCount >= self::MIN_TO_INDEX;
    }

    /**
     * The one species every pet on the page shares, or null for a mix. A page
     * of only cats can say "cats", which is what people type into a search box.
     */
    public function onlyPetType(): ?string
    {
        return count($this->petTypes) === 1 ? array_key_first($this->petTypes) : null;
    }

    public function countrySegment(): string
    {
        return strtolower($this->city->country);
    }
}
