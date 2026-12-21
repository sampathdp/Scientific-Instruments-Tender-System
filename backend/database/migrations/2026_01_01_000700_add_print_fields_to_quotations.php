<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Optional header fields printed on the quotation (Make / Availability / Warranty). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            $table->string('make', 150)->nullable()->after('currency');
            $table->string('availability', 255)->nullable()->after('make');
            $table->string('warranty', 100)->nullable()->after('availability');
        });
    }

    public function down(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            $table->dropColumn(['make', 'availability', 'warranty']);
        });
    }
};
