<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // For MongoDB we don't need to create table schema
        // MongoDB is schema-less, so we can skip this or leave it empty
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No need to drop table in MongoDB for this project
    }
};