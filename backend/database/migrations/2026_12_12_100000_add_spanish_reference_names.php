<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Re-running the seeders would overwrite names edited in the admin panel, so
 * existing databases get only the Spanish name, and only where it is missing.
 */
return new class extends Migration
{
    private const PET_TYPES = [
        'cat' => 'Gato',
        'dog' => 'Perro',
        'bird' => 'Ave',
        'fish' => 'Pez',
        'rabbit' => 'Conejo',
        'hamster' => 'Hámster',
        'guinea-pig' => 'Cobaya',
        'mouse' => 'Ratón',
        'rat' => 'Rata',
        'gerbil' => 'Jerbo',
        'ferret' => 'Hurón',
        'chinchilla' => 'Chinchilla',
        'hedgehog' => 'Erizo',
        'sugar-glider' => 'Petauro del azúcar',
        'lizard' => 'Lagarto',
        'snake' => 'Serpiente',
        'turtle' => 'Tortuga',
        'frog' => 'Rana',
        'axolotl' => 'Ajolote',
        'spider' => 'Araña',
        'scorpion' => 'Escorpión',
        'snail' => 'Caracol',
        'crab' => 'Cangrejo',
        'horse' => 'Caballo',
        'goat' => 'Cabra',
        'sheep' => 'Oveja',
        'pig' => 'Cerdo',
        'donkey' => 'Burro',
        'cattle' => 'Ganado vacuno',
        'chicken' => 'Gallina',
        'duck' => 'Pato',
    ];

    private const CATEGORIES = [
        'cat' => [
            'Siamese' => 'Siamés',
            'Persian' => 'Persa',
            'Maine Coon' => 'Maine Coon',
            'British Shorthair' => 'Británico de pelo corto',
            'Ragdoll' => 'Ragdoll',
            'Bengal' => 'Bengalí',
            'Sphynx' => 'Sphynx',
            'Scottish Fold' => 'Scottish Fold',
            'Abyssinian' => 'Abisinio',
            'Mixed Breed' => 'Mestizo',
            'Long-haired' => 'Pelo largo',
            'Short-haired' => 'Pelo corto',
            'Indoor' => 'De interior',
            'Outdoor' => 'De exterior',
        ],
        'dog' => [
            'Labrador Retriever' => 'Labrador retriever',
            'Golden Retriever' => 'Golden retriever',
            'German Shepherd' => 'Pastor alemán',
            'Beagle' => 'Beagle',
            'Bulldog' => 'Bulldog',
            'Poodle' => 'Caniche',
            'Rottweiler' => 'Rottweiler',
            'Yorkshire Terrier' => 'Yorkshire terrier',
            'Boxer' => 'Bóxer',
            'Dachshund' => 'Perro salchicha',
            'Shiba Inu' => 'Shiba Inu',
            'Husky' => 'Husky',
            'Mixed Breed' => 'Mestizo',
            'Small Breed' => 'Raza pequeña',
            'Medium Breed' => 'Raza mediana',
            'Large Breed' => 'Raza grande',
            'Trained' => 'Entrenado',
        ],
    ];

    /** Only cities whose Spanish name differs; the rest fall back to English. */
    private const CITIES = [
        'IN' => [
            'Mumbai' => 'Bombay',
            'Kolkata' => 'Calcuta',
        ],
        'CN' => [
            'Shanghai' => 'Shanghái',
            'Beijing' => 'Pekín',
            'Guangzhou' => 'Cantón',
        ],
        'US' => [
            'New York' => 'Nueva York',
            'Philadelphia' => 'Filadelfia',
        ],
        'ID' => [
            'Jakarta' => 'Yakarta',
        ],
        'BD' => [
            'Dhaka' => 'Daca',
        ],
        'RU' => [
            'Moscow' => 'Moscú',
            'Saint Petersburg' => 'San Petersburgo',
            'Yekaterinburg' => 'Ekaterimburgo',
            'Kazan' => 'Kazán',
            'Nizhny Novgorod' => 'Nizhni Nóvgorod',
            'Chelyabinsk' => 'Cheliábinsk',
            'Rostov-on-Don' => 'Rostov del Don',
            'Volgograd' => 'Volgogrado',
            'Saratov' => 'Sarátov',
            'Tolyatti' => 'Toliatti',
        ],
        'ET' => [
            'Addis Ababa' => 'Adís Abeba',
        ],
        'MX' => [
            'Mexico City' => 'Ciudad de México',
        ],
        'JP' => [
            'Tokyo' => 'Tokio',
            'Kyoto' => 'Kioto',
        ],
        'EG' => [
            'Cairo' => 'El Cairo',
            'Giza' => 'Guiza',
            'Alexandria' => 'Alejandría',
            'Port Said' => 'Puerto Saíd',
        ],
        'PH' => [
            'Quezon City' => 'Ciudad Quezón',
            'Davao City' => 'Ciudad de Davao',
            'Cebu City' => 'Ciudad de Cebú',
        ],
        'CD' => [
            'Kinshasa' => 'Kinsasa',
        ],
        'VN' => [
            'Ho Chi Minh City' => 'Ciudad Ho Chi Minh',
            'Hanoi' => 'Hanói',
        ],
        'IR' => [
            'Tehran' => 'Teherán',
        ],
        'TR' => [
            'Istanbul' => 'Estambul',
            'Izmir' => 'Esmirna',
        ],
        'DE' => [
            'Hamburg' => 'Hamburgo',
            'Munich' => 'Múnich',
            'Cologne' => 'Colonia',
            'Frankfurt' => 'Fráncfort',
        ],
        'GB' => [
            'London' => 'Londres',
        ],
        'FR' => [
            'Paris' => 'París',
            'Marseille' => 'Marsella',
            'Nice' => 'Niza',
            'Strasbourg' => 'Estrasburgo',
        ],
        'ZA' => [
            'Johannesburg' => 'Johannesburgo',
            'Cape Town' => 'Ciudad del Cabo',
        ],
        'IT' => [
            'Rome' => 'Roma',
            'Milan' => 'Milán',
            'Naples' => 'Nápoles',
            'Turin' => 'Turín',
            'Bologna' => 'Bolonia',
            'Florence' => 'Florencia',
        ],
        'MM' => [
            'Yangon' => 'Rangún',
        ],
        'KR' => [
            'Seoul' => 'Seúl',
        ],
        'SD' => [
            'Khartoum' => 'Jartum',
            'Port Sudan' => 'Puerto Sudán',
        ],
        'ES' => [
            'Seville' => 'Sevilla',
        ],
        'DZ' => [
            'Algiers' => 'Argel',
            'Oran' => 'Orán',
            'Constantine' => 'Constantina',
        ],
        'IQ' => [
            'Baghdad' => 'Bagdad',
            'Basra' => 'Basora',
        ],
        'YE' => [
            'Sanaa' => 'Saná',
            'Aden' => 'Adén',
        ],
        'MA' => [
            'Fes' => 'Fez',
            'Marrakesh' => 'Marrakech',
            'Tangier' => 'Tánger',
        ],
        'PL' => [
            'Warsaw' => 'Varsovia',
            'Kraków' => 'Cracovia',
            'Łódź' => 'Lodz',
            'Wrocław' => 'Breslavia',
        ],
        'UZ' => [
            'Tashkent' => 'Taskent',
            'Samarkand' => 'Samarcanda',
            'Bukhara' => 'Bujará',
        ],
        'SA' => [
            'Riyadh' => 'Riad',
            'Jeddah' => 'Yeda',
            'Mecca' => 'La Meca',
        ],
        'CI' => [
            'Abidjan' => 'Abiyán',
            'Yamoussoukro' => 'Yamusukro',
        ],
    ];

    public function up(): void
    {
        foreach (self::PET_TYPES as $slug => $name) {
            $this->addSpanishName('pet_types', $name, 'slug = ?', [$slug]);
        }

        foreach (self::CATEGORIES as $petType => $categories) {
            foreach ($categories as $english => $name) {
                $this->addSpanishName(
                    'categories',
                    $name,
                    'slug = ? AND pet_type_id IN (SELECT id FROM pet_types WHERE slug = ?)',
                    [Str::slug($english), $petType],
                );
            }
        }

        foreach (self::CITIES as $country => $cities) {
            foreach ($cities as $english => $name) {
                $this->addSpanishName('cities', $name, "name->>'en' = ? AND country = ?", [$english, $country]);
            }
        }
    }

    public function down(): void
    {
        // Admins may have edited these names since; leaving them is harmless.
    }

    /** @param list<string> $bindings */
    private function addSpanishName(string $table, string $name, string $where, array $bindings): void
    {
        DB::update(
            "UPDATE {$table} SET name = jsonb_set(name, '{es}', to_jsonb(?::text))
             WHERE COALESCE(name->>'es', '') = '' AND {$where}",
            [$name, ...$bindings],
        );
    }
};
