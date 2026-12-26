<?php

namespace App\Services\Sms;

use App\Models\SmsGateway;
use App\Models\SmsMessage;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Sends SMS through the platform gateway or a shop's own gateway and logs every attempt.
 */
class SmsService
{
    public function sendFromPlatform(Tenant $tenant, string $message, string $kind, ?User $actor = null): SmsMessage
    {
        return $this->deliver(SmsGateway::platform(), 'platform', $tenant->id, (string) $tenant->phone, $message, $kind, $actor);
    }

    public function sendFromPlatformTo(string $to, string $message, string $kind, ?int $tenantId = null, ?User $actor = null): SmsMessage
    {
        return $this->deliver(SmsGateway::platform(), 'platform', $tenantId, $to, $message, $kind, $actor);
    }

    public function sendFromShop(Tenant $tenant, string $to, string $message, string $kind, ?User $actor = null): SmsMessage
    {
        return $this->deliver(SmsGateway::forTenant($tenant->id), 'shop', $tenant->id, $to, $message, $kind, $actor);
    }

    /**
     * Sri Lankan mobile number as 947XXXXXXXX, or null when it cannot receive SMS.
     */
    public static function normalizePhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        return preg_match('/^(?:0094|94|0)?(7\d{8})$/', $digits, $match) ? '94'.$match[1] : null;
    }

    private function deliver(?SmsGateway $gateway, string $via, ?int $tenantId, string $to, string $message, string $kind, ?User $actor): SmsMessage
    {
        $recipient = self::normalizePhone($to);
        $error = null;

        try {
            if ($gateway === null || ! $gateway->is_active) {
                throw new RuntimeException(__('SMS gateway is not set up.'));
            }
            if ($recipient === null) {
                throw new RuntimeException(__('Not a valid Sri Lankan mobile number.'));
            }

            $this->call($gateway, $recipient, $message);
        } catch (RuntimeException $e) {
            $error = $e->getMessage();
        } catch (Throwable $e) {
            // The raw message may contain the request URL and its keys.
            report(new RuntimeException('SMS delivery failed: '.$e::class));
            $error = __('Could not reach the SMS provider.');
        }

        return SmsMessage::create([
            'tenant_id' => $tenantId,
            'user_id' => $actor?->id,
            'sent_via' => $via,
            'kind' => $kind,
            'recipient' => $recipient ?? Str::limit($to, 28, ''),
            'message' => $message,
            'status' => $error === null ? 'sent' : 'failed',
            'error' => $error === null ? null : Str::limit($error, 250, ''),
        ]);
    }

    private function call(SmsGateway $gateway, string $to, string $message): void
    {
        $credentials = $gateway->credentials ?? [];
        $http = Http::timeout(10)->connectTimeout(5)->acceptJson()->withoutRedirecting();

        try {
            $response = match ($gateway->provider) {
                'notify_lk' => $http->asForm()->post('https://app.notify.lk/api/v1/send', [
                    'user_id' => $credentials['user_id'] ?? '',
                    'api_key' => $credentials['api_key'] ?? '',
                    'sender_id' => $gateway->sender_id,
                    'to' => $to,
                    'message' => $message,
                    ...(Str::isAscii($message) ? [] : ['type' => 'unicode']),
                ]),
                'text_lk' => $http->withToken($credentials['api_key'] ?? '')->post('https://app.text.lk/api/v3/sms/send', [
                    'recipient' => $to,
                    'sender_id' => $gateway->sender_id,
                    'type' => 'plain',
                    'message' => $message,
                ]),
                'custom' => $http
                    ->when(filled($credentials['api_key'] ?? null), fn ($request) => $request->withToken($credentials['api_key']))
                    ->post($credentials['url'] ?? '', [
                        $credentials['to_param'] ?? 'to' => $to,
                        $credentials['message_param'] ?? 'message' => $message,
                        ...(filled($gateway->sender_id) ? [$credentials['sender_param'] ?? 'sender_id' => $gateway->sender_id] : []),
                    ]),
            };
        } catch (Throwable $e) {
            throw new \Exception('request failed', previous: null);
        }

        $this->ensureAccepted($gateway, $response);
    }

    private function ensureAccepted(SmsGateway $gateway, Response $response): void
    {
        $status = $response->json('status');
        $accepted = $gateway->provider === 'custom'
            ? $response->successful() && ! in_array($status, ['error', 'failed', false], true)
            : $response->successful() && $status === 'success';

        if (! $accepted) {
            $reason = $response->json('message');

            throw new RuntimeException(is_string($reason) && $reason !== ''
                ? $reason
                : __('The SMS provider rejected the message (HTTP :code).', ['code' => $response->status()]));
        }
    }
}
