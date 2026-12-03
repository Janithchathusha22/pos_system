<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\CustomerLedgerEntry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Patients / Customers, medical profile (allergies, chronic conditions, refills), and khata (credit) ledger.
 */
class CustomerController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('Pos/Customers/Index', [
            'customers' => Customer::query()
                ->when($request->string('search')->toString(), fn ($q, $term) => $q->where(fn ($inner) => $inner
                    ->where('name', 'like', "%{$term}%")
                    ->orWhere('phone', 'like', "%{$term}%")
                    ->orWhere('nic_no', 'like', "%{$term}%")))
                ->orderByDesc('balance')
                ->orderBy('name')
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
            'age' => ['nullable', 'integer', 'min:0', 'max:130'],
            'gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'nic_no' => ['nullable', 'string', 'max:32'],
            'allergies' => ['nullable', 'string', 'max:500'],
            'chronic_conditions' => ['nullable', 'string', 'max:500'],
            'next_refill_date' => ['nullable', 'date'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
        ]);

        Customer::create([...$data, 'credit_limit' => $data['credit_limit'] ?? 0]);

        return back()->with('success', __('Patient / Customer added.'));
    }

    public function update(Request $request, Customer $customer): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'age' => ['nullable', 'integer', 'min:0', 'max:130'],
            'gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'nic_no' => ['nullable', 'string', 'max:32'],
            'allergies' => ['nullable', 'string', 'max:500'],
            'chronic_conditions' => ['nullable', 'string', 'max:500'],
            'next_refill_date' => ['nullable', 'date'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
        ]);

        $customer->update($data);

        return back()->with('success', __('Patient / Customer updated.'));
    }

    public function show(Customer $customer): Response
    {
        return Inertia::render('Pos/Customers/Show', [
            'customer' => $customer,
            'ledger' => $customer->ledger()->limit(100)->get(),
            'prescriptions' => $customer->prescriptions()->with('doctor:id,name,slmc_reg_no', 'sales:id,prescription_id,invoice_no,total')->limit(20)->get(),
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
