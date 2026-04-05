<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\TaskController;

Route::get('/test', function () {
    return response()->json(['message' => 'API working!']);
});

Route::apiResource('tasks', TaskController::class);
Route::match(['patch', 'put', 'post'], 'tasks/{task}/complete', [TaskController::class, 'complete']);