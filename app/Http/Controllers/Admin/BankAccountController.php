<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Super admin: the bank account users pay to. Access is enforced by the "super_admin" route middleware.
 */
class BankAccountController extends Controller
{
    public function edit(): Response
    {
        $account = BankAccount::with('updatedBy:id,name')->first();

        return Inertia::render('Admin/BankAccount', [
            'account' => $account === null ? null : [
                ...$account->only(['bank_name', 'branch', 'account_name', 'account_number', 'is_published']),
                'updated_by' => $account->updatedBy?->name,
                'updated_at' => $account->updated_at?->toIso8601String(),
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'bank_name' => ['required', 'string', 'max:80'],
            'branch' => ['nullable', 'string', 'max:80'],
            'account_name' => ['required', 'string', 'max:120'],
            'account_number' => ['required', 'string', 'max:40', 'regex:/^[0-9][0-9 -]*$/'],
        ]);

        $account = BankAccount::firstOrNew();
        $account->fill([...$data, 'updated_by' => $request->user()->id])->save();

        return back()->with('success', $account->is_published
            ? __('Bank account saved. Users see the new details now.')
            : __('Bank account saved. Publish it to show it to users.'));
    }

    public function publish(Request $request): RedirectResponse
    {
        $data = $request->validate(['is_published' => ['required', 'boolean']]);
        BankAccount::firstOrFail()->update(['is_published' => $data['is_published'], 'updated_by' => $request->user()->id]);

        return back()->with('success', $data['is_published']
            ? __('Published. Users can see the bank account.')
            : __('Unpublished. Users cannot see the bank account or start a new payment.'));
    }
}
