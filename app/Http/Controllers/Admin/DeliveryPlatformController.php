<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\DeliveryConnection;
use App\Models\DeliveryPlatform;
use App\Models\Tenant;
use App\Services\Delivery\UberEatsClient;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

/**
 * Super admin: Uber Eats keys, and which branches may take Uber Eats or PickMe Food orders.
 * Access is enforced by the "super_admin" route middleware.
 */
class DeliveryPlatformController extends Controller
{
    public function index(): Response
    {
        $uber = DeliveryPlatform::uberEats();

        return Inertia::render('Admin/DeliveryPlatforms', [
            'uber' => [
                'client_id' => $uber?->credentials['client_id'] ?? '',
                'has_secret' => filled($uber?->credentials['client_secret'] ?? null),
                'environment' => $uber?->environment ?? 'sandbox',
                'is_enabled' => $uber?->is_enabled ?? false,
            ],
            'webhookUrl' => route('api.webhooks.uber-eats'),
            'connections' => DeliveryConnection::withoutGlobalScopes()
                ->with(['tenant:id,name', 'branch' => fn ($query) => $query->withoutGlobalScopes()->select('id', 'name')])
                ->orderByDesc('id')
                ->get(),
            'shops' => Tenant::orderBy('name')->get(['id', 'name']),
            'branches' => Branch::withoutGlobalScopes()->orderBy('name')->get(['id', 'tenant_id', 'name']),
        ]);
    }

    public function updateUber(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'client_id' => ['required', 'string', 'max:200'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'environment' => ['required', Rule::in(['sandbox', 'production'])],
            'is_enabled' => ['required', 'boolean'],
        ]);

        $uber = DeliveryPlatform::uberEats() ?? new DeliveryPlatform(['platform' => DeliveryPlatform::UBER_EATS]);
        $secret = $data['client_secret'] ?? null;

        // A blank secret keeps the saved one, but only for the same app.
        if (blank($secret) && $uber->exists && $uber->credentials['client_id'] === $data['client_id'] && $uber->environment === $data['environment']) {
            $secret = $uber->credentials['client_secret'];
        }
        if (blank($secret)) {
            throw ValidationException::withMessages(['client_secret' => __('Enter the client secret from the Uber developer dashboard.')]);
        }

        $uber->fill([
            'environment' => $data['environment'],
            'is_enabled' => $data['is_enabled'],
            'credentials' => ['client_id' => $data['client_id'], 'client_secret' => $secret],
        ])->save();

        return back()->with('success', __('Uber Eats settings saved.'));
    }

    public function testUber(UberEatsClient $uber): RedirectResponse
    {
        try {
            $uber->checkCredentials();
        } catch (Throwable $e) {
            return back()->with('error', __('Uber Eats connection failed: :error', ['error' => $e->getMessage()]));
        }

        return back()->with('success', __('Uber Eats accepted the keys.'));
    }

    public function storeConnection(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'platform' => ['required', Rule::in(array_keys(DeliveryPlatform::NAMES))],
            'branch_id' => ['required', 'integer', 'exists:branches,id', Rule::unique('delivery_connections')->where('platform', $request->input('platform'))],
            'external_store_id' => $this->storeIdRules($request->input('platform')),
        ], ['branch_id.unique' => __('This branch already has this platform. Change it in the list.')]);

        DeliveryConnection::create([...$data, 'tenant_id' => Branch::withoutGlobalScopes()->findOrFail($data['branch_id'])->tenant_id]);

        return back()->with('success', __('Permission given.'));
    }

    public function updateConnection(Request $request, int $connection): RedirectResponse
    {
        $connection = DeliveryConnection::withoutGlobalScopes()->findOrFail($connection);
        $data = $request->validate([
            'is_allowed' => ['sometimes', 'boolean'],
            'external_store_id' => ['sometimes', ...$this->storeIdRules($connection->platform, $connection->id)],
        ]);
        $connection->update($data);

        return back()->with('success', __('Saved.'));
    }

    /**
     * Orders are sent to the shop that owns the store ID, so one ID can belong to only one branch.
     *
     * @return list<mixed>
     */
    private function storeIdRules(?string $platform, ?int $ignore = null): array
    {
        return [
            'nullable',
            ...($platform === DeliveryPlatform::UBER_EATS ? ['uuid', 'lowercase'] : ['prohibited']),
            Rule::unique('delivery_connections')->where('platform', $platform)->ignore($ignore),
        ];
    }
}
