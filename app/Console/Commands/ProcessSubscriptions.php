<?php

namespace App\Console\Commands;

use App\Services\Billing\SubscriptionService;
use Illuminate\Console\Command;

class ProcessSubscriptions extends Command
{
    protected $signature = 'subscriptions:process';

    protected $description = 'Send 5-day, 3-day and ended subscription SMS reminders and mark ended shops as expired';

    public function handle(SubscriptionService $subscriptions): int
    {
        $result = $subscriptions->process();
        $this->info("Sent: {$result['sent']}, failed: {$result['failed']}, newly expired: {$result['expired']}");

        return self::SUCCESS;
    }
}
