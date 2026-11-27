<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('Settings/Users', [
            'users' => User::with('roles:id,name', 'branch:id,name')
                ->where('tenant_id', $request->user()->tenant_id)
                ->orderBy('name')
                ->get()
                ->map(fn (User $user) => [
                    ...$user->only(['id', 'name', 'email', 'locale', 'is_active', 'branch_id']),
                    'role' => $user->roles->first()?->name,
                    'branch' => $user->branch?->name,
                ]),
            'roles' => $this->assignableRoles($request->user()),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate($this->rules($request, null));

        $user = User::create([...$data, 'tenant_id' => $request->user()->tenant_id]);
        $user->assignRole($data['role']);

        return back()->with('success', __('User created.'));
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        abort_unless($user->tenant_id === $request->user()->tenant_id, 404);
        abort_if($user->hasRole('owner') && ! $request->user()->hasRole('owner'), 403);

        $data = $request->validate($this->rules($request, $user));
        $data = array_filter($data, fn ($value, $key) => ! in_array($key, ['password', 'pin'], true) || filled($value), ARRAY_FILTER_USE_BOTH);

        $user->update($data);
        $user->syncRoles([$data['role']]);

        return back()->with('success', __('User updated.'));
    }

    /**
     * @return array<string, mixed>
     */
    private function rules(Request $request, ?User $user): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user?->id)],
            'password' => [$user ? 'nullable' : 'required', Password::min(8)],
            'pin' => ['nullable', 'digits_between:4,6'],
            'role' => ['required', Rule::in($this->assignableRoles($request->user()))],
            'branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $request->user()->tenant_id)],
            'locale' => ['required', Rule::in(array_keys(config('industries.locales')))],
            'is_active' => ['boolean'],
        ];
    }

    /**
     * @return list<string>
     */
    private function assignableRoles(User $actor): array
    {
        return $actor->hasRole('owner') ? User::ROLES : array_values(array_diff(User::ROLES, ['owner']));
    }
}
