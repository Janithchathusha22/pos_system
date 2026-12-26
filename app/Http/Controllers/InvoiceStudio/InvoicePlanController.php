<?php

namespace App\Http\Controllers\InvoiceStudio;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use App\Models\InvoicePlanOrder;
use App\Services\InvoiceStudio\InvoiceQuotaService;
use App\Services\Sms\SuperAdminAlert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InvoicePlanController extends Controller
{
    public function __construct(private readonly InvoiceQuotaService $quota) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);

        $orders = InvoicePlanOrder::where('user_id', $user->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (InvoicePlanOrder $order): array => [
                'id' => $order->id,
                'plan_code' => $order->plan_code,
                'plan_name' => config("invoice_plans.plans.{$order->plan_code}.name", $order->plan_code),
                'amount_lkr' => (float) $order->amount_lkr,
                'invoice_limit' => $order->invoice_limit,
                'duration_days' => $order->duration_days,
                'reference_no' => $order->reference_no,
                'slip_path' => $order->slip_path,
                'status' => $order->status,
                'admin_note' => $order->admin_note,
                'created_at' => $order->created_at?->toDateTimeString(),
                'reviewed_at' => $order->reviewed_at?->toDateTimeString(),
            ]);

        return Inertia::render('InvoiceStudio/Plans', [
            'profile' => $profile,
            'quota' => $this->quota->summary($user),
            'plans' => array_values(config('invoice_plans.plans', [])),
            'bankPayment' => BankAccount::forBuyers(),
            'orders' => $orders,
        ]);
    }

    public function storeOrder(Request $request): RedirectResponse
    {
        $user = $request->user();
        $paidPlanCodes = ['starter_100', 'pro_300', 'business_1000'];

        $data = $request->validate([
            'plan_code' => ['required', Rule::in($paidPlanCodes)],
            'reference_no' => ['nullable', 'string', 'max:80'],
            'note' => ['nullable', 'string', 'max:300'],
            'slip' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
        ]);

        $plan = config("invoice_plans.plans.{$data['plan_code']}");
        $slipPath = null;

        if ($request->hasFile('slip')) {
            $dir = public_path('uploads/payment-slips');
            File::ensureDirectoryExists($dir);
            $file = $request->file('slip');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $filename = 'slip-'.$user->id.'-'.Str::random(10).'.'.$ext;
            $file->move($dir, $filename);
            $slipPath = '/uploads/payment-slips/'.$filename;
        }

        $order = InvoicePlanOrder::create([
            'user_id' => $user->id,
            'plan_code' => $data['plan_code'],
            'amount_lkr' => (float) $plan['price_lkr'],
            'invoice_limit' => (int) $plan['invoice_limit'],
            'duration_days' => (int) ($plan['duration_days'] ?? 30),
            'payment_method' => 'bank_transfer',
            'reference_no' => $data['reference_no'] ?: null,
            'slip_path' => $slipPath,
            'note' => $data['note'] ?: null,
            'status' => 'pending',
        ]);

        // Sent after the page is returned, so a slow SMS provider does not delay the buyer.
        defer(fn () => app(SuperAdminAlert::class)->planOrder($order));

        return back()->with('success', __('Payment request submitted! Admin will verify and activate your 30-day plan shortly.'));
    }
}
