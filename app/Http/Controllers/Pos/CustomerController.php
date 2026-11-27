<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\CustomerLedgerEntry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Customers, khata (credit) ledger and partial repayments.
 */
class CustomerController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('Pos/Customers/Index', [
            'customers' => Customer::query()
                ->when($request->string('search')->toString(), fn ($q, $term) => $q->where(fn ($inner) => $inner->where('name', 'like', "%{$term}%")->orWhere('phone', 'like', "%{$term}%")))
                ->orderByDesc('balance')
                ->paginate(30)
                ->withQueryString(),
            'filters' => $request->only('search'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
        ]);

        Customer::create([...$data, 'credit_limit' => $data['credit_limit'] ?? 0]);

        return back()->with('success', __('Customer added.'));
    }

    public function show(Customer $customer): Response
    {
        return Inertia::render('Pos/Customers/Show', [
            'customer' => $customer,
            'ledger' => $customer->ledger()->limit(100)->get(),
        ]);
    }

    public function repay(Request $request, Customer $customer): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0'],
            'note' => ['nullable', 'string', 'max:160'],
        ]);

        DB::transaction(function () use ($customer, $data, $request) {
            $customer = Customer::lockForUpdate()->findOrFail($customer->id);
            $customer->balance = round((float) $customer->balance - (float) $data['amount'], 2);
            $customer->save();

            CustomerLedgerEntry::create([
                'customer_id' => $customer->id,
                'user_id' => $request->user()->id,
                'type' => 'credit',
                'amount' => $data['amount'],
                'balance_after' => $customer->balance,
                'note' => $data['note'] ?? 'Repayment',
            ]);
        });

        return back()->with('success', __('Repayment recorded.'));
    }
}
