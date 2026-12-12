<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ChatbotController;
use App\Http\Controllers\AuthController;

// Public Health, Models, NLP, Document & Chat Routes
Route::get('/health', [ChatbotController::class, 'healthCheck']);
Route::get('/models', [ChatbotController::class, 'getModels']);
Route::post('/chat', [ChatbotController::class, 'sendMessage']);
Route::post('/nlp/analyze', [ChatbotController::class, 'analyzeNlp']);

Route::prefix('documents')->group(function () {
    Route::post('/upload', [ChatbotController::class, 'uploadDocument']);
    Route::get('/status', [ChatbotController::class, 'documentStatus']);
    Route::post('/remove', [ChatbotController::class, 'removeDocument']);
});

// Authentication Routes
Route::prefix('auth')->group(function () {
    Route::post('/google', [AuthController::class, 'googleSignIn']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
});

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});
