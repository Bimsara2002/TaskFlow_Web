<?php

namespace App\Models;

use MongoDB\Laravel\Eloquent\Model as MongoModel;

class Task extends MongoModel
{
    protected $connection = 'mongodb';
    protected $collection = 'tasks';

    protected $fillable = [
        'title',
        'description',
        'due_date',
        'priority',
        'status',
        'user_id',
    ];
    protected $casts = [
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public function getRouteKeyName(): string
    {
        return '_id';
    }
}
