<?php

use App\Http\Controllers\Delivery\UberEatsWebhookController;
use App\Http\Controllers\Gym\GymIotController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| IoT Hardware & External Webhook Routes (Stateless, CSRF-Exempt)
|--------------------------------------------------------------------------
*/

Route::post('/iot/gym/checkin', [GymIotController::class, 'webhookCheckin'])
    ->name('api.iot.gym.checkin')
    ->middleware('throttle:120,1');

// Signed by Uber with our client secret.
Route::post('/webhooks/uber-eats', UberEatsWebhookController::class)
    ->name('api.webhooks.uber-eats')
    ->middleware('throttle:600,1');
