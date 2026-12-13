<?php

namespace Database\Seeders;

use App\Models\City;
use Illuminate\Database\Seeder;

class CitySeeder extends Seeder
{
    /**
     * Seed approved cities for a curated set of countries.
     *
     * Note: This project stores the country as ISO 3166-1 alpha-2 code in `cities.country`.
     * Countries are maintained separately in the `countries` table.
     */
    public function run(): void
    {
        $countryCities = [
            'IN' => [
                ['en' => 'Mumbai', 'es' => 'Bombay'],
                ['en' => 'Delhi'],
                ['en' => 'Bengaluru'],
                ['en' => 'Chennai'],
                ['en' => 'Hyderabad'],
                ['en' => 'Kolkata', 'es' => 'Calcuta'],
                ['en' => 'Pune'],
                ['en' => 'Ahmedabad'],
                ['en' => 'Jaipur'],
            ],
            'CN' => [
                ['en' => 'Shanghai', 'es' => 'Shanghái'],
                ['en' => 'Beijing', 'es' => 'Pekín'],
                ['en' => 'Guangzhou', 'es' => 'Cantón'],
                ['en' => 'Shenzhen'],
                ['en' => 'Chongqing'],
                ['en' => 'Tianjin'],
                ['en' => 'Wuhan'],
                ['en' => 'Chengdu'],
                ['en' => 'Hangzhou'],
            ],
            'US' => [
                ['en' => 'New York', 'es' => 'Nueva York'],
                ['en' => 'Los Angeles'],
                ['en' => 'Chicago'],
                ['en' => 'Houston'],
                ['en' => 'Phoenix'],
                ['en' => 'Philadelphia', 'es' => 'Filadelfia'],
                ['en' => 'San Antonio'],
                ['en' => 'San Diego'],
                ['en' => 'Dallas'],
            ],
            'ID' => [
                ['en' => 'Jakarta', 'es' => 'Yakarta'],
                ['en' => 'Surabaya'],
                ['en' => 'Bandung'],
                ['en' => 'Medan'],
                ['en' => 'Bekasi'],
                ['en' => 'Depok'],
                ['en' => 'Tangerang'],
                ['en' => 'Semarang'],
            ],
            'PK' => [
                ['en' => 'Karachi'],
                ['en' => 'Lahore'],
                ['en' => 'Faisalabad'],
                ['en' => 'Rawalpindi'],
                ['en' => 'Multan'],
                ['en' => 'Gujranwala'],
                ['en' => 'Peshawar'],
                ['en' => 'Quetta'],
            ],
            'NG' => [
                ['en' => 'Lagos'],
                ['en' => 'Abuja'],
                ['en' => 'Ibadan'],
                ['en' => 'Benin City'],
                ['en' => 'Port Harcourt'],
                ['en' => 'Onitsha'],
                ['en' => 'Enugu'],
                ['en' => 'Aba'],
            ],
            'BR' => [
                ['en' => 'São Paulo'],
                ['en' => 'Rio de Janeiro'],
                ['en' => 'Belo Horizonte'],
                ['en' => 'Brasília'],
                ['en' => 'Salvador'],
                ['en' => 'Fortaleza'],
                ['en' => 'Recife'],
                ['en' => 'Porto Alegre'],
            ],
            'BD' => [
                ['en' => 'Dhaka', 'es' => 'Daca'],
                ['en' => 'Chittagong'],
                ['en' => 'Gazipur'],
                ['en' => 'Narayanganj'],
                ['en' => 'Khulna'],
                ['en' => 'Sylhet'],
                ['en' => 'Rajshahi'],
            ],
            'RU' => [
                ['en' => 'Moscow', 'ru' => 'Москва', 'vi' => 'Mát-xcơ-va', 'es' => 'Moscú'],
                ['en' => 'Saint Petersburg', 'ru' => 'Санкт-Петербург', 'vi' => 'Xanh Pê-téc-bua', 'es' => 'San Petersburgo'],
                ['en' => 'Novosibirsk', 'ru' => 'Новосибирск', 'vi' => 'Nô-vô-xi-biếc'],
                ['en' => 'Yekaterinburg', 'ru' => 'Екатеринбург', 'es' => 'Ekaterimburgo'],
                ['en' => 'Kazan', 'ru' => 'Казань', 'es' => 'Kazán'],
                ['en' => 'Nizhny Novgorod', 'ru' => 'Нижний Новгород', 'es' => 'Nizhni Nóvgorod'],
                ['en' => 'Chelyabinsk', 'ru' => 'Челябинск', 'es' => 'Cheliábinsk'],
                ['en' => 'Samara', 'ru' => 'Самара'],
                ['en' => 'Omsk', 'ru' => 'Омск'],
                ['en' => 'Rostov-on-Don', 'ru' => 'Ростов-на-Дону', 'es' => 'Rostov del Don'],
                ['en' => 'Ufa', 'ru' => 'Уфа'],
                ['en' => 'Krasnoyarsk', 'ru' => 'Красноярск'],
                ['en' => 'Perm', 'ru' => 'Пермь'],
                ['en' => 'Voronezh', 'ru' => 'Воронеж'],
                ['en' => 'Volgograd', 'ru' => 'Волгоград', 'es' => 'Volgogrado'],
                ['en' => 'Saratov', 'ru' => 'Саратов', 'es' => 'Sarátov'],
                ['en' => 'Krasnodar', 'ru' => 'Краснодар'],
                ['en' => 'Tolyatti', 'ru' => 'Тольятти', 'es' => 'Toliatti'],
                ['en' => 'Izhevsk', 'ru' => 'Ижевск'],
                ['en' => 'Barnaul', 'ru' => 'Барнаул'],
            ],
            'ET' => [
                ['en' => 'Addis Ababa', 'es' => 'Adís Abeba'],
                ['en' => 'Dire Dawa'],
                ['en' => 'Mekelle'],
                ['en' => 'Gondar'],
                ['en' => 'Hawassa'],
                ['en' => 'Bahir Dar'],
            ],
            'MX' => [
                ['en' => 'Mexico City', 'es' => 'Ciudad de México'],
                ['en' => 'Guadalajara'],
                ['en' => 'Monterrey'],
                ['en' => 'Puebla'],
                ['en' => 'Toluca'],
                ['en' => 'Tijuana'],
                ['en' => 'León'],
                ['en' => 'Querétaro'],
            ],
            'JP' => [
                ['en' => 'Tokyo', 'es' => 'Tokio'],
                ['en' => 'Yokohama'],
                ['en' => 'Osaka'],
                ['en' => 'Nagoya'],
                ['en' => 'Sapporo'],
                ['en' => 'Fukuoka'],
                ['en' => 'Kobe'],
                ['en' => 'Kyoto', 'es' => 'Kioto'],
            ],
            'EG' => [
                ['en' => 'Cairo', 'es' => 'El Cairo'],
                ['en' => 'Giza', 'es' => 'Guiza'],
                ['en' => 'Alexandria', 'es' => 'Alejandría'],
                ['en' => 'Shubra El-Kheima'],
                ['en' => 'Port Said', 'es' => 'Puerto Saíd'],
                ['en' => 'Suez'],
                ['en' => 'Mansoura'],
            ],
            'PH' => [
                ['en' => 'Quezon City', 'es' => 'Ciudad Quezón'],
                ['en' => 'Manila'],
                ['en' => 'Davao City', 'es' => 'Ciudad de Davao'],
                ['en' => 'Cebu City', 'es' => 'Ciudad de Cebú'],
                ['en' => 'Caloocan'],
                ['en' => 'Makati'],
                ['en' => 'Pasig'],
            ],
            'CD' => [
                ['en' => 'Kinshasa', 'es' => 'Kinsasa'],
                ['en' => 'Lubumbashi'],
                ['en' => 'Mbuji-Mayi'],
                ['en' => 'Kisangani'],
                ['en' => 'Kananga'],
                ['en' => 'Kolwezi'],
            ],
            'VN' => [
                ['en' => 'Ho Chi Minh City', 'vi' => 'Thành phố Hồ Chí Minh', 'ru' => 'Хошимин', 'es' => 'Ciudad Ho Chi Minh'],
                ['en' => 'Hanoi', 'vi' => 'Hà Nội', 'ru' => 'Ханой', 'es' => 'Hanói'],
                ['en' => 'Da Nang', 'vi' => 'Đà Nẵng', 'ru' => 'Дананг'],
                ['en' => 'Can Tho', 'vi' => 'Cần Thơ', 'ru' => 'Кантхо'],
                ['en' => 'Hai Phong', 'vi' => 'Hải Phòng', 'ru' => 'Хайфон'],
                ['en' => 'Bien Hoa', 'vi' => 'Biên Hòa', 'ru' => 'Бьенхоа'],
                ['en' => 'Hue', 'vi' => 'Huế', 'ru' => 'Хюэ'],
                ['en' => 'Nha Trang', 'vi' => 'Nha Trang', 'ru' => 'Нячанг'],
                ['en' => 'Vung Tau', 'vi' => 'Vũng Tàu', 'ru' => 'Вунгтау'],
            ],
            'IR' => [
                ['en' => 'Tehran', 'es' => 'Teherán'],
                ['en' => 'Mashhad'],
                ['en' => 'Isfahan'],
                ['en' => 'Karaj'],
                ['en' => 'Shiraz'],
                ['en' => 'Tabriz'],
                ['en' => 'Qom'],
            ],
            'TR' => [
                ['en' => 'Istanbul', 'es' => 'Estambul'],
                ['en' => 'Ankara'],
                ['en' => 'Izmir', 'es' => 'Esmirna'],
                ['en' => 'Bursa'],
                ['en' => 'Antalya'],
                ['en' => 'Adana'],
                ['en' => 'Konya'],
            ],
            'DE' => [
                ['en' => 'Berlin'],
                ['en' => 'Hamburg', 'es' => 'Hamburgo'],
                ['en' => 'Munich', 'es' => 'Múnich'],
                ['en' => 'Cologne', 'es' => 'Colonia'],
                ['en' => 'Frankfurt', 'es' => 'Fráncfort'],
                ['en' => 'Stuttgart'],
                ['en' => 'Düsseldorf'],
            ],
            'TH' => [
                ['en' => 'Bangkok'],
                ['en' => 'Nonthaburi'],
                ['en' => 'Samut Prakan'],
                ['en' => 'Chiang Mai'],
                ['en' => 'Hat Yai'],
                ['en' => 'Phuket'],
            ],
            'TZ' => [
                ['en' => 'Dar es Salaam'],
                ['en' => 'Mwanza'],
                ['en' => 'Arusha'],
                ['en' => 'Dodoma'],
                ['en' => 'Mbeya'],
                ['en' => 'Morogoro'],
            ],
            'GB' => [
                ['en' => 'London', 'es' => 'Londres'],
                ['en' => 'Birmingham'],
                ['en' => 'Manchester'],
                ['en' => 'Leeds'],
                ['en' => 'Liverpool'],
                ['en' => 'Bristol'],
                ['en' => 'Sheffield'],
            ],
            'FR' => [
                ['en' => 'Paris', 'es' => 'París'],
                ['en' => 'Marseille', 'es' => 'Marsella'],
                ['en' => 'Lyon'],
                ['en' => 'Toulouse'],
                ['en' => 'Nice', 'es' => 'Niza'],
                ['en' => 'Nantes'],
                ['en' => 'Strasbourg', 'es' => 'Estrasburgo'],
            ],
            'ZA' => [
                ['en' => 'Johannesburg', 'es' => 'Johannesburgo'],
                ['en' => 'Cape Town', 'es' => 'Ciudad del Cabo'],
                ['en' => 'Durban'],
                ['en' => 'Pretoria'],
                ['en' => 'Soweto'],
                ['en' => 'Bloemfontein'],
            ],
            'IT' => [
                ['en' => 'Rome', 'es' => 'Roma'],
                ['en' => 'Milan', 'es' => 'Milán'],
                ['en' => 'Naples', 'es' => 'Nápoles'],
                ['en' => 'Turin', 'es' => 'Turín'],
                ['en' => 'Palermo'],
                ['en' => 'Bologna', 'es' => 'Bolonia'],
                ['en' => 'Florence', 'es' => 'Florencia'],
            ],
            'KE' => [
                ['en' => 'Nairobi'],
                ['en' => 'Mombasa'],
                ['en' => 'Kisumu'],
                ['en' => 'Nakuru'],
                ['en' => 'Eldoret'],
                ['en' => 'Thika'],
            ],
            'MM' => [
                ['en' => 'Yangon', 'es' => 'Rangún'],
                ['en' => 'Mandalay'],
                ['en' => 'Naypyidaw'],
                ['en' => 'Mawlamyine'],
                ['en' => 'Bago'],
            ],
            'CO' => [
                ['en' => 'Bogotá'],
                ['en' => 'Medellín'],
                ['en' => 'Cali'],
                ['en' => 'Barranquilla'],
                ['en' => 'Cartagena'],
                ['en' => 'Bucaramanga'],
            ],
            'KR' => [
                ['en' => 'Seoul', 'es' => 'Seúl'],
                ['en' => 'Busan'],
                ['en' => 'Incheon'],
                ['en' => 'Daegu'],
                ['en' => 'Daejeon'],
                ['en' => 'Gwangju'],
                ['en' => 'Suwon'],
            ],
            'SD' => [
                ['en' => 'Khartoum', 'es' => 'Jartum'],
                ['en' => 'Omdurman'],
                ['en' => 'Port Sudan', 'es' => 'Puerto Sudán'],
                ['en' => 'Kassala'],
                ['en' => 'El Obeid'],
            ],
            'UG' => [
                ['en' => 'Kampala'],
                ['en' => 'Wakiso'],
                ['en' => 'Mukono'],
                ['en' => 'Gulu'],
                ['en' => 'Mbarara'],
            ],
            'ES' => [
                ['en' => 'Madrid'],
                ['en' => 'Barcelona'],
                ['en' => 'Valencia'],
                ['en' => 'Seville', 'es' => 'Sevilla'],
                ['en' => 'Zaragoza'],
                ['en' => 'Málaga'],
            ],
            'DZ' => [
                ['en' => 'Algiers', 'es' => 'Argel'],
                ['en' => 'Oran', 'es' => 'Orán'],
                ['en' => 'Constantine', 'es' => 'Constantina'],
                ['en' => 'Annaba'],
                ['en' => 'Batna'],
            ],
            'IQ' => [
                ['en' => 'Baghdad', 'es' => 'Bagdad'],
                ['en' => 'Basra', 'es' => 'Basora'],
                ['en' => 'Mosul'],
                ['en' => 'Erbil'],
                ['en' => 'Najaf'],
                ['en' => 'Karbala'],
            ],
            'AR' => [
                ['en' => 'Buenos Aires'],
                ['en' => 'Córdoba'],
                ['en' => 'Rosario'],
                ['en' => 'Mendoza'],
                ['en' => 'La Plata'],
            ],
            'AF' => [
                ['en' => 'Kabul'],
                ['en' => 'Kandahar'],
                ['en' => 'Herat'],
                ['en' => 'Mazar-i-Sharif'],
                ['en' => 'Jalalabad'],
            ],
            'YE' => [
                ['en' => 'Sanaa', 'es' => 'Saná'],
                ['en' => 'Aden', 'es' => 'Adén'],
                ['en' => 'Taiz'],
                ['en' => 'Al Hudaydah'],
                ['en' => 'Ibb'],
            ],
            'CA' => [
                ['en' => 'Toronto'],
                ['en' => 'Montreal'],
                ['en' => 'Vancouver'],
                ['en' => 'Calgary'],
                ['en' => 'Edmonton'],
                ['en' => 'Ottawa'],
            ],
            'AO' => [
                ['en' => 'Luanda'],
                ['en' => 'Huambo'],
                ['en' => 'Lobito'],
                ['en' => 'Benguela'],
                ['en' => 'Lubango'],
            ],
            'UA' => [
                ['en' => 'Kyiv', 'uk' => 'Київ'],
                ['en' => 'Kharkiv', 'uk' => 'Харків'],
                ['en' => 'Odesa', 'uk' => 'Одеса'],
                ['en' => 'Dnipro', 'uk' => 'Дніпро'],
                ['en' => 'Lviv', 'uk' => 'Львів'],
                ['en' => 'Zaporizhzhia', 'uk' => 'Запоріжжя'],
                ['en' => 'Kryvyi Rih', 'uk' => 'Кривий Ріг'],
                ['en' => 'Mykolaiv', 'uk' => 'Миколаїв'],
                ['en' => 'Mariupol', 'uk' => 'Маріуполь'],
                ['en' => 'Vinnytsia', 'uk' => 'Вінниця'],
                ['en' => 'Chernihiv', 'uk' => 'Чернігів'],
                ['en' => 'Poltava', 'uk' => 'Полтава'],
                ['en' => 'Cherkasy', 'uk' => 'Черкаси'],
                ['en' => 'Sumy', 'uk' => 'Суми'],
                ['en' => 'Zhytomyr', 'uk' => 'Житомир'],
                ['en' => 'Kropyvnytskyi', 'uk' => 'Кропивницький'],
                ['en' => 'Rivne', 'uk' => 'Рівне'],
                ['en' => 'Ternopil', 'uk' => 'Тернопіль'],
                ['en' => 'Ivano-Frankivsk', 'uk' => 'Івано-Франківськ'],
                ['en' => 'Chernivtsi', 'uk' => 'Чернівці'],
                ['en' => 'Khmelnytskyi', 'uk' => 'Хмельницький'],
                ['en' => 'Kramatorsk', 'uk' => 'Краматорськ'],
                ['en' => 'Melitopol', 'uk' => 'Мелітополь'],
                ['en' => 'Berdyansk', 'uk' => 'Бердянськ'],
                ['en' => 'Sloviansk', 'uk' => 'Слов’янськ'],
            ],

            'MA' => [
                ['en' => 'Casablanca'],
                ['en' => 'Rabat'],
                ['en' => 'Fes', 'es' => 'Fez'],
                ['en' => 'Marrakesh', 'es' => 'Marrakech'],
                ['en' => 'Tangier', 'es' => 'Tánger'],
                ['en' => 'Agadir'],
            ],
            'PL' => [
                ['en' => 'Warsaw', 'es' => 'Varsovia'],
                ['en' => 'Kraków', 'es' => 'Cracovia'],
                ['en' => 'Łódź', 'es' => 'Lodz'],
                ['en' => 'Wrocław', 'es' => 'Breslavia'],
                ['en' => 'Poznań'],
                ['en' => 'Gdańsk'],
            ],
            'UZ' => [
                ['en' => 'Tashkent', 'es' => 'Taskent'],
                ['en' => 'Samarkand', 'es' => 'Samarcanda'],
                ['en' => 'Bukhara', 'es' => 'Bujará'],
                ['en' => 'Namangan'],
                ['en' => 'Andijan'],
            ],
            'MY' => [
                ['en' => 'Kuala Lumpur'],
                ['en' => 'Petaling Jaya'],
                ['en' => 'Subang Jaya'],
                ['en' => 'Johor Bahru'],
                ['en' => 'Penang'],
            ],
            'MZ' => [
                ['en' => 'Maputo'],
                ['en' => 'Matola'],
                ['en' => 'Beira'],
                ['en' => 'Nampula'],
                ['en' => 'Chimoio'],
            ],
            'GH' => [
                ['en' => 'Accra'],
                ['en' => 'Kumasi'],
                ['en' => 'Tamale'],
                ['en' => 'Takoradi'],
                ['en' => 'Cape Coast'],
            ],
            'PE' => [
                ['en' => 'Lima'],
                ['en' => 'Arequipa'],
                ['en' => 'Trujillo'],
                ['en' => 'Chiclayo'],
                ['en' => 'Piura'],
            ],
            'SA' => [
                ['en' => 'Riyadh', 'es' => 'Riad'],
                ['en' => 'Jeddah', 'es' => 'Yeda'],
                ['en' => 'Mecca', 'es' => 'La Meca'],
                ['en' => 'Medina'],
                ['en' => 'Dammam'],
                ['en' => 'Khobar'],
            ],
            'MG' => [
                ['en' => 'Antananarivo'],
                ['en' => 'Toamasina'],
                ['en' => 'Antsirabe'],
                ['en' => 'Fianarantsoa'],
                ['en' => 'Mahajanga'],
            ],
            'CI' => [
                ['en' => 'Abidjan', 'es' => 'Abiyán'],
                ['en' => 'Bouaké'],
                ['en' => 'Daloa'],
                ['en' => 'San-Pédro'],
                ['en' => 'Yamoussoukro', 'es' => 'Yamusukro'],
            ],
        ];

        foreach ($countryCities as $country => $cities) {
            $country = strtoupper($country);

            foreach ($cities as $cityData) {
                $enName = $cityData['en'];
                $translations = $cityData;

                // Check if city exists by name in English or slug (safer)
                $city = City::where('country', $country)
                    ->where('name->en', $enName)
                    ->first();

                if (! $city) {
                    City::create([
                        'name' => $translations,
                        'country' => $country,
                        'approved_at' => now(),
                        'created_by' => null,
                        'description' => null,
                    ]);

                    continue;
                }

                // Update translations for existing cities
                $city->update([
                    'name' => $translations,
                ]);

                if ($city->approved_at === null) {
                    $city->approve();
                }
            }
        }
    }
}
