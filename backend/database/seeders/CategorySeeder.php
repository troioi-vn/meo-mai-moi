<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\PetType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class CategorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Define categories for each pet type
        $categoriesByPetType = [
            'cat' => [
                // Breeds
                ['name' => ['en' => 'Siamese', 'vi' => 'Siamese', 'ru' => 'Сиамская', 'uk' => 'Сіамська', 'es' => 'Siamés'], 'description' => ''],
                ['name' => ['en' => 'Persian', 'vi' => 'Ba Tư', 'ru' => 'Персидская', 'uk' => 'Перська', 'es' => 'Persa'], 'description' => ''],
                ['name' => ['en' => 'Maine Coon', 'vi' => 'Maine Coon', 'ru' => 'Мейн-кун', 'uk' => 'Мейн-кун', 'es' => 'Maine Coon'], 'description' => ''],
                ['name' => ['en' => 'British Shorthair', 'vi' => 'Anh lông ngắn', 'ru' => 'Британская короткошерстная', 'uk' => 'Британська короткошерста', 'es' => 'Británico de pelo corto'], 'description' => ''],
                ['name' => ['en' => 'Ragdoll', 'vi' => 'Ragdoll', 'ru' => 'Рэгдолл', 'uk' => 'Регдолл', 'es' => 'Ragdoll'], 'description' => ''],
                ['name' => ['en' => 'Bengal', 'vi' => 'Bengal', 'ru' => 'Бенгальская', 'uk' => 'Бенгальська', 'es' => 'Bengalí'], 'description' => ''],
                ['name' => ['en' => 'Sphynx', 'vi' => 'Sphynx', 'ru' => 'Сфинкс', 'uk' => 'Сфінкс', 'es' => 'Sphynx'], 'description' => ''],
                ['name' => ['en' => 'Scottish Fold', 'vi' => 'Tai cụp', 'ru' => 'Шотландская вислоухая', 'uk' => 'Шотландська висловуха', 'es' => 'Scottish Fold'], 'description' => ''],
                ['name' => ['en' => 'Abyssinian', 'vi' => 'Abyssinian', 'ru' => 'Абиссинская', 'uk' => 'Абіссінська', 'es' => 'Abisinio'], 'description' => ''],
                ['name' => ['en' => 'Mixed Breed', 'vi' => 'Lai', 'ru' => 'Смешанная порода', 'uk' => 'Метис', 'es' => 'Mestizo'], 'description' => ''],
                // Characteristics
                ['name' => ['en' => 'Long-haired', 'vi' => 'Lông dài', 'ru' => 'Длинношерстная', 'uk' => 'Довгошерста', 'es' => 'Pelo largo'], 'description' => ''],
                ['name' => ['en' => 'Short-haired', 'vi' => 'Lông ngắn', 'ru' => 'Короткошерстная', 'uk' => 'Короткошерста', 'es' => 'Pelo corto'], 'description' => ''],
                ['name' => ['en' => 'Indoor', 'vi' => 'Trong nhà', 'ru' => 'Домашняя', 'uk' => 'Домашня', 'es' => 'De interior'], 'description' => ''],
                ['name' => ['en' => 'Outdoor', 'vi' => 'Ngoài trời', 'ru' => 'Уличная', 'uk' => 'Вулична', 'es' => 'De exterior'], 'description' => ''],
            ],
            'dog' => [
                // Breeds
                ['name' => ['en' => 'Labrador Retriever', 'vi' => 'Labrador', 'ru' => 'Лабрадор-ретривер', 'uk' => 'Лабрадор-ретривер', 'es' => 'Labrador retriever'], 'description' => ''],
                ['name' => ['en' => 'Golden Retriever', 'vi' => 'Golden', 'ru' => 'Голден-ретривер', 'uk' => 'Голден-ретривер', 'es' => 'Golden retriever'], 'description' => ''],
                ['name' => ['en' => 'German Shepherd', 'vi' => 'Becgie Đức', 'ru' => 'Немецкая овчарка', 'uk' => 'Німецька вівчарка', 'es' => 'Pastor alemán'], 'description' => ''],
                ['name' => ['en' => 'Beagle', 'vi' => 'Beagle', 'ru' => 'Бигль', 'uk' => 'Бігль', 'es' => 'Beagle'], 'description' => ''],
                ['name' => ['en' => 'Bulldog', 'vi' => 'Bulldog', 'ru' => 'Бульдог', 'uk' => 'Бульдог', 'es' => 'Bulldog'], 'description' => ''],
                ['name' => ['en' => 'Poodle', 'vi' => 'Poodle', 'ru' => 'Пудель', 'uk' => 'Пудель', 'es' => 'Caniche'], 'description' => ''],
                ['name' => ['en' => 'Rottweiler', 'vi' => 'Rottweiler', 'ru' => 'Ротвейлер', 'uk' => 'Ротвейлер', 'es' => 'Rottweiler'], 'description' => ''],
                ['name' => ['en' => 'Yorkshire Terrier', 'vi' => 'Yorkshire', 'ru' => 'Йоркширский терьер', 'uk' => 'Йоркширський тер’єр', 'es' => 'Yorkshire terrier'], 'description' => ''],
                ['name' => ['en' => 'Boxer', 'vi' => 'Boxer', 'ru' => 'Боксер', 'uk' => 'Боксер', 'es' => 'Bóxer'], 'description' => ''],
                ['name' => ['en' => 'Dachshund', 'vi' => 'Lạp xưởng', 'ru' => 'Такса', 'uk' => 'Такса', 'es' => 'Perro salchicha'], 'description' => ''],
                ['name' => ['en' => 'Shiba Inu', 'vi' => 'Shiba Inu', 'ru' => 'Сиба-ину', 'uk' => 'Сіба-іну', 'es' => 'Shiba Inu'], 'description' => ''],
                ['name' => ['en' => 'Husky', 'vi' => 'Husky', 'ru' => 'Хаски', 'uk' => 'Хаскі', 'es' => 'Husky'], 'description' => ''],
                ['name' => ['en' => 'Mixed Breed', 'vi' => 'Lai', 'ru' => 'Смешанная порода', 'uk' => 'Метис', 'es' => 'Mestizo'], 'description' => ''],
                // Characteristics
                ['name' => ['en' => 'Small Breed', 'vi' => 'Giống nhỏ', 'ru' => 'Маленькая порода', 'uk' => 'Мала порода', 'es' => 'Raza pequeña'], 'description' => ''],
                ['name' => ['en' => 'Medium Breed', 'vi' => 'Giống trung bình', 'ru' => 'Средняя порода', 'uk' => 'Середня порода', 'es' => 'Raza mediana'], 'description' => ''],
                ['name' => ['en' => 'Large Breed', 'vi' => 'Giống lớn', 'ru' => 'Большая порода', 'uk' => 'Велика порода', 'es' => 'Raza grande'], 'description' => ''],
                ['name' => ['en' => 'Trained', 'vi' => 'Đã huấn luyện', 'ru' => 'Обученная', 'uk' => 'Дресирована', 'es' => 'Entrenado'], 'description' => ''],
            ],
        ];

        foreach ($categoriesByPetType as $petTypeSlug => $categories) {
            $petType = PetType::where('slug', $petTypeSlug)->first();

            if (! $petType) {
                $this->command->warn("Pet type '{$petTypeSlug}' not found, skipping categories.");

                continue;
            }

            foreach ($categories as $categoryData) {
                $enName = $categoryData['name']['en'];
                $translations = $categoryData['name'];

                Category::updateOrCreate(
                    [
                        'slug' => Str::slug($enName),
                        'pet_type_id' => $petType->id,
                    ],
                    [
                        'name' => $translations,
                        'description' => $categoryData['description'],
                        'approved_at' => now(),
                    ]
                );
            }

            $this->command->info('Seeded '.count($categories)." categories for {$petType->name}.");
        }
    }
}
