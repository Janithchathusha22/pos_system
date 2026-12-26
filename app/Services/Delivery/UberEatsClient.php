<?php

namespace App\Services\Delivery;

use App\Models\DeliveryPlatform;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Uber Eats Marketplace API (https://developer.uber.com/docs/eats). Production use needs Uber's written approval.
 */
class UberEatsClient
{
    private const HOSTS = [
        'production' => ['auth' => 'https://auth.uber.com', 'api' => 'https://api.uber.com'],
        'sandbox' => ['auth' => 'https://sandbox-login.uber.com', 'api' => 'https://test-api.uber.com'],
    ];

    /** Reasons Uber accepts when a shop refuses an order. */
    public const DENY_CODES = ['ITEM_AVAILABILITY', 'CAPACITY', 'STORE_CLOSED', 'OTHER'];

    /**
     * @return array<string, mixed>
     */
    public function order(string $orderId): array
    {
        return $this->call('get', "/v2/eats/order/{$orderId}")->json() ?? [];
    }

    public function accept(string $orderId, string $reference): void
    {
        $this->call('post', "/v1/eats/orders/{$orderId}/accept_pos_order", ['reason' => 'Accepted by the shop', 'external_reference_id' => $reference]);
    }

    public function deny(string $orderId, string $code, string $explanation): void
    {
        $this->call('post', "/v1/eats/orders/{$orderId}/deny_pos_order", ['reason' => ['code' => $code, 'explanation' => $explanation]]);
    }

    /** Gets a new access token, to check that the saved keys work. */
    public function checkCredentials(): void
    {
        $platform = $this->platform();
        Cache::forget($this->tokenKey($platform));
        $this->token($platform);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function call(string $method, string $path, array $body = []): Response
    {
        $platform = $this->platform();
        $response = $this->request($platform)->{$method}($path, $body);

        if ($response->status() === 401) {
            Cache::forget($this->tokenKey($platform));
            $response = $this->request($platform)->{$method}($path, $body);
        }

        if ($response->failed()) {
            throw new RuntimeException("Uber Eats answered with error {$response->status()}.");
        }

        return $response;
    }

    private function request(DeliveryPlatform $platform): PendingRequest
    {
        return Http::baseUrl(self::HOSTS[$platform->environment]['api'])
            ->withToken($this->token($platform))
            ->acceptJson()
            ->connectTimeout(4)
            ->timeout(8);
    }

    /** Uber allows few token requests, so a token is kept until shortly before it ends. */
    private function token(DeliveryPlatform $platform): string
    {
        $saved = Cache::get($this->tokenKey($platform));
        if ($saved !== null) {
            return Crypt::decryptString($saved);
        }

        $response = Http::asForm()->connectTimeout(4)->timeout(8)->post(self::HOSTS[$platform->environment]['auth'].'/oauth/v2/token', [
            'client_id' => $platform->credentials['client_id'],
            'client_secret' => $platform->credentials['client_secret'],
            'grant_type' => 'client_credentials',
            'scope' => 'eats.order',
        ]);
        $token = $response->json('access_token');

        if ($response->failed() || ! is_string($token)) {
            throw new RuntimeException("Uber Eats refused the client ID or secret (error {$response->status()}).");
        }

        Cache::put($this->tokenKey($platform), Crypt::encryptString($token), max(60, (int) $response->json('expires_in', 3600) - 3600));

        return $token;
    }

    private function tokenKey(DeliveryPlatform $platform): string
    {
        return "uber-eats-token:{$platform->environment}:".sha1($platform->credentials['client_id'].$platform->credentials['client_secret']);
    }

    private function platform(): DeliveryPlatform
    {
        return DeliveryPlatform::uberEats() ?? throw new RuntimeException('Uber Eats is not set up.');
    }
}
