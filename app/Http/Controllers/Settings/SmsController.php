<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\SmsGateway;
use App\Models\SmsMessage;
use App\Models\TenantNotice;
use App\Services\Sms\SmsGatewaySettings;
use App\Services\Sms\SmsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * A shop's own SMS gateway, used for messages to its customers.
 */
class SmsController extends Controller
{
    public function edit(Request $request): Response
    {
        $tenantId = $request->user()->tenant_id;

        return Inertia::render('Settings/Sms', [
            'gateway' => SmsGateway::forTenant($tenantId)?->summary(),
            'messages' => SmsMessage::where('tenant_id', $tenantId)
                ->where('sent_via', 'shop')
                ->orderByDesc('id')
                ->limit(50)
                ->get(['id', 'kind', 'recipient', 'message', 'status', 'error', 'created_at']),
        ]);
    }

    public function update(Request $request, SmsGatewaySettings $settings): RedirectResponse
    {
        $settings->save($request, $request->user()->tenant_id, allowCustom: false);

        return back()->with('success', __('SMS gateway saved.'));
    }

    public function send(Request $request, SmsService $sms): RedirectResponse
    {
        $data = $request->validate([
            'to' => ['required', 'string', 'max:32'],
            'message' => ['required', 'string', 'max:600'],
        ]);
        $result = $sms->sendFromShop($request->user()->tenant, $data['to'], $data['message'], 'manual', $request->user());

        return $result->wasSent()
            ? back()->with('success', __('SMS sent.'))
            : back()->with('error', __('SMS not sent: :error', ['error' => $result->error]));
    }

    public function dismissNotice(Request $request, TenantNotice $notice): RedirectResponse
    {
        abort_unless($notice->tenant_id === $request->user()->tenant_id, 404);
        $notice->update(['dismissed_at' => now()]);

        return back();
    }
}
