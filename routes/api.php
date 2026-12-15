<?php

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
