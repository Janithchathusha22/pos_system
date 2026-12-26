<?php

namespace App\Services\Sms;

use App\Models\SmsGateway;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Validates and saves gateway settings for the platform, a shop owner, or a super admin acting for a shop.
 */
class SmsGatewaySettings
{
    public function save(Request $request, ?int $tenantId, bool $allowCustom): SmsGateway
    {
        $data = $request->validate([
            'provider' => ['required', Rule::in($allowCustom ? SmsGateway::PROVIDERS : SmsGateway::SHOP_PROVIDERS)],
            'sender_id' => ['nullable', 'required_unless:provider,custom', 'string', 'max:32'],
            'user_id' => ['nullable', 'required_if:provider,notify_lk', 'string', 'max:64'],
            'api_key' => ['nullable', 'string', 'max:500'],
            'url' => ['nullable', 'required_if:provider,custom', 'url:http,https', 'max:500'],
            'to_param' => ['nullable', 'string', 'max:40', 'regex:/^[\w.-]+$/'],
            'message_param' => ['nullable', 'string', 'max:40', 'regex:/^[\w.-]+$/'],
            'sender_param' => ['nullable', 'string', 'max:40', 'regex:/^[\w.-]+$/'],
            'is_active' => ['boolean'],
        ]);

        $existing = $tenantId === null ? SmsGateway::platform() : SmsGateway::forTenant($tenantId);
        $credentials = ['api_key' => $data['api_key'] ?? null];

        // A blank key keeps the saved one, but only for the same destination, so a key is never sent elsewhere.
        $sameDestination = $existing?->provider === $data['provider']
            && ($data['provider'] !== 'custom' || ($existing->credentials['url'] ?? null) === $data['url']);
        if (blank($credentials['api_key']) && $sameDestination) {
            $credentials['api_key'] = $existing->credentials['api_key'] ?? null;
        }

        if ($data['provider'] !== 'custom' && blank($credentials['api_key'])) {
            throw ValidationException::withMessages(['api_key' => __('Enter the API key from your SMS provider.')]);
        }

        if ($data['provider'] === 'notify_lk') {
            $credentials['user_id'] = $data['user_id'];
        } elseif ($data['provider'] === 'custom') {
            $credentials += [
                'url' => $data['url'],
                'to_param' => ($data['to_param'] ?? null) ?: 'to',
                'message_param' => ($data['message_param'] ?? null) ?: 'message',
                'sender_param' => ($data['sender_param'] ?? null) ?: 'sender_id',
            ];
        }

        $gateway = $existing ?? new SmsGateway(['tenant_id' => $tenantId]);
        $gateway->fill([
            'provider' => $data['provider'],
            'sender_id' => $data['sender_id'] ?? null,
            'credentials' => $credentials,
            'is_active' => $data['is_active'] ?? true,
        ])->save();

        return $gateway;
    }
}
