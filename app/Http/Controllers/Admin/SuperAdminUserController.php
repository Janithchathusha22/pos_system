<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Rules\SriLankanMobile;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Super admin logins. Access is enforced by the "super_admin" route middleware.
 */
class SuperAdminUserController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Admin/Admins', [
            'admins' => User::where('is_super_admin', true)->orderBy('id')->get(['id', 'name', 'email', 'phone', 'is_active']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate($this->rules(null));

        User::create([...$data, 'locale' => 'en', 'is_active' => true, 'is_super_admin' => true]);

        return back()->with('success', __('Super admin :name created.', ['name' => $data['name']]));
    }

    public function update(Request $request, User $admin): RedirectResponse
    {
        abort_unless($admin->isSuperAdmin(), 404);

        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([...$this->rules($admin), 'is_active' => ['required', 'boolean']]);

        // This also guarantees that at least one active super admin always remains.
        if ($admin->is($request->user()) && ! $data['is_active']) {
            throw ValidationException::withMessages(['is_active' => __('You cannot deactivate your own account.')]);
        }

        if (blank($data['password'] ?? null)) {
            unset($data['password']);
        }
        $admin->update($data);

        return back()->with('success', __('Super admin :name saved.', ['name' => $admin->name]));
    }

    /**
     * @return array<string, mixed>
     */
    private function rules(?User $admin): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($admin?->id)],
            'phone' => ['nullable', 'string', 'max:32', new SriLankanMobile],
            'password' => [$admin ? 'nullable' : 'required', 'string', Password::min(10)],
        ];
    }
}
