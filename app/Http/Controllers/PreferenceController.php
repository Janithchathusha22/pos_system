<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PreferenceController extends Controller
{
    /**
     * Instant EN | සිං | தமி switch, persisted on the user so each cashier keeps their language.
     */
    public function locale(Request $request): RedirectResponse
    {
        $data = $request->validate(['locale' => ['required', Rule::in(array_keys(config('industries.locales')))]]);

        $request->session()->put('locale', $data['locale']);
        $request->user()?->update(['locale' => $data['locale']]);

        return back();
    }

    public function branch(Request $request): RedirectResponse
    {
        $data = $request->validate(['branch_id' => ['required', 'integer']]);

        $branch = Branch::findOrFail($data['branch_id']);
        $request->user()->update(['branch_id' => $branch->id]);

        return back()->with('success', __('Switched to :branch', ['branch' => $branch->name]));
    }
}
