<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ChatbotController;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::get('/health', [ChatbotController::class, 'healthCheck']);
Route::get('/models', [ChatbotController::class, 'getModels']);
Route::post('/chat', [ChatbotController::class, 'sendMessage']);