<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Media\PrivateMedia;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class MedicalRecord extends Model implements HasMedia
{
    /** @use HasFactory<Factory<self>> */
    use HasFactory;

    use InteractsWithMedia;

    protected $fillable = [
        'pet_id',
        'record_type',
        'description',
        'record_date',
        'vet_name',
    ];

    protected $casts = [
        'record_date' => 'date',
    ];

    protected $appends = ['photos'];

    /**
     * @return BelongsTo<Pet, $this>
     */
    public function pet(): BelongsTo
    {
        return $this->belongsTo(Pet::class);
    }

    /**
     * Register media collections for this model.
     */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('photos')
            ->useDisk(PrivateMedia::DISK)
            ->withResponsiveImagesIf(! app()->environment('testing'))
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/jpg', 'image/gif']);
    }

    /**
     * Register media conversions for this model.
     */
    public function registerMediaConversions(?Media $media = null): void
    {
        if (app()->environment('testing')) {
            return;
        }

        $this->addMediaConversion('thumb')
            ->fit(Fit::Crop, 256, 256);

        $this->addMediaConversion('medium')
            ->width(1024)
            ->height(1024);

        $this->addMediaConversion('webp')
            ->withResponsiveImages()
            ->width(1024)
            ->height(1024)
            ->format('webp');
    }

    /**
     * Get all photos for this medical record as an array.
     *
     * @return array<int, array{id: int, url: string, thumb_url: string|null, medium_url: string|null, webp_url: string|null, srcset: string|null, sources: array<int, array{type: string, srcset: string}>, width: int|null, height: int|null, is_primary: bool, processing: bool}>
     */
    public function getPhotosAttribute(): array
    {
        $media = $this->getMedia('photos');

        return $media->map(function (Media $item): array {
            return MediaImageSerializer::serialize($item);
        })->toArray();
    }
}
