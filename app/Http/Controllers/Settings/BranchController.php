<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['required', 'alpha_num', 'max:8', Rule::unique('branches', 'code')->where('tenant_id', $request->user()->tenant_id)],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);

        Branch::create([...$data, 'code' => strtoupper($data['code']), 'is_active' => true]);

        return back()->with('success', __('Branch added.'));
    }
}
