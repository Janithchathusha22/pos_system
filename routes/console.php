<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Hourly in working hours, so a failed reminder is retried. Each reminder is sent only once.
Schedule::command('subscriptions:process')
    ->timezone('Asia/Colombo')
    ->hourly()
    ->between('9:00', '18:30')
    ->withoutOverlapping();
