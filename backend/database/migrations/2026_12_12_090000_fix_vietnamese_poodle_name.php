<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** The seeder shipped the Russian name as the Vietnamese one. */
return new class extends Migration
{
    public function up(): void
    {
        DB::update(
            "UPDATE categories SET name = jsonb_set(name::jsonb, '{vi}', '\"Poodle\"')
             WHERE name->>'en' = 'Poodle' AND name->>'vi' = 'Пудель'",
        );
    }

    public function down(): void
    {
        // The old value was a mistake; there is nothing to restore.
    }
};
