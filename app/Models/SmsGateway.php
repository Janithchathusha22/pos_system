<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/**
 * SMS provider account. tenant_id = null is the platform gateway used for subscription reminders.
 */
#[Fillable(['tenant_id', 'provider', 'sender_id', 'credentials', 'is_active'])]
#[Hidden(['credentials'])]
class SmsGateway extends Model
{
    /** Providers a shop owner may set up; "custom" calls any URL, so only a super admin may configure it. */
    public const SHOP_PROVIDERS = ['notify_lk', 'text_lk'];

    public const PROVIDERS = ['notify_lk', 'text_lk', 'custom'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['credentials' => 'encrypted:array', 'is_active' => 'boolean'];
    }

    public static function platform(): ?self
    {
        return static::whereNull('tenant_id')->first();
    }

    public static function forTenant(int $tenantId): ?self
    {
        return static::where('tenant_id', $tenantId)->first();
    }

    /**
     * Settings that are safe to show in the browser. Secrets are never sent back.
     *
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $isCustom = $this->provider === 'custom';

        return [
            'provider' => $this->provider,
            'sender_id' => $this->sender_id,
            'is_active' => $this->is_active,
            'user_id' => $this->credentials['user_id'] ?? '',
            'has_api_key' => filled($this->credentials['api_key'] ?? null),
            'url' => $isCustom ? ($this->credentials['url'] ?? '') : '',
            'to_param' => $this->credentials['to_param'] ?? 'to',
            'message_param' => $this->credentials['message_param'] ?? 'message',
            'sender_param' => $this->credentials['sender_param'] ?? 'sender_id',
        ];
    }
}
