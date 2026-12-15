<?php

namespace App\Http\Controllers\Gym;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Gym\Concerns\EnsuresGymTables;
use App\Models\GymMember;
use App\Models\GymSchedule;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Gym Workout Schedules, Group Classes & Personal Training Sessions.
 */
class GymScheduleController extends Controller
{
    use EnsuresGymTables;

    public function index(Request $request): Response
    {
        $this->ensureGymTables();
        $branchId = $request->user()->branch_id;

        $schedules = GymSchedule::query()
            ->with('member:id,member_code,full_name')
            ->where('branch_id', $branchId)
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get()
            ->map(fn (GymSchedule $s) => [
                ...$s->only([
                    'id', 'gym_member_id', 'title', 'schedule_type', 'trainer_name',
                    'day_of_week', 'start_time', 'end_time', 'exercises_json', 'is_active',
                ]),
                'member_label' => $s->member ? "{$s->member->member_code} · {$s->member->full_name}" : null,
            ]);

        return Inertia::render('Gym/Schedules', [
            'schedules' => $schedules,
            'members' => GymMember::where('branch_id', $branchId)->orderBy('full_name')->get(['id', 'member_code', 'full_name']),
            'days' => GymSchedule::DAYS,
            'types' => GymSchedule::TYPES,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureGymTables();
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'schedule_type' => ['required', Rule::in(GymSchedule::TYPES)],
            'gym_member_id' => ['nullable', 'integer', Rule::exists('gym_members', 'id')->where('tenant_id', $tenantId)],
            'trainer_name' => ['nullable', 'string', 'max:100'],
            'day_of_week' => ['required', Rule::in(GymSchedule::DAYS)],
            'start_time' => ['nullable', 'string', 'max:16'],
            'end_time' => ['nullable', 'string', 'max:16'],
            'exercises_text' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['boolean'],
        ]);

        $exercises = collect(preg_split('/\r?\n/', (string) ($data['exercises_text'] ?? '')))
            ->map(fn ($line) => trim($line))
            ->filter()
            ->values()
            ->all();

        GymSchedule::create([
            'branch_id' => $request->user()->branch_id,
            'gym_member_id' => $data['gym_member_id'] ?? null,
            'title' => $data['title'],
            'schedule_type' => $data['schedule_type'],
            'trainer_name' => $data['trainer_name'] ?? null,
            'day_of_week' => $data['day_of_week'],
            'start_time' => $data['start_time'] ?? null,
            'end_time' => $data['end_time'] ?? null,
            'exercises_json' => $exercises,
            'is_active' => $data['is_active'] ?? true,
        ]);

        return back()->with('success', __('Gym schedule created.'));
    }

    public function destroy(GymSchedule $schedule): RedirectResponse
    {
        $this->ensureGymTables();
        $schedule->delete();

        return back()->with('success', __('Schedule removed.'));
    }
}
