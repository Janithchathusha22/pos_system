<?php

namespace App\Http\Controllers\Computer;

use App\Http\Controllers\Computer\Concerns\EnsuresComputerTables;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\RepairJob;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RepairJobController extends Controller
{
    use EnsuresComputerTables;

    public function index(Request $request): Response
    {
        $this->ensureComputerTables();
        $branchId = $request->user()->branch_id;
        $status = $request->string('status')->toString();
        $search = trim($request->string('search')->toString());

        $jobs = RepairJob::with(['technician:id,name', 'customer:id,name,phone'])
            ->where('branch_id', $branchId)
            ->when($status && $status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($inner) use ($search) {
                    $inner->where('job_no', 'like', "%{$search}%")
                        ->orWhere('customer_name', 'like', "%{$search}%")
                        ->orWhere('customer_phone', 'like', "%{$search}%")
                        ->orWhere('device_brand_model', 'like', "%{$search}%")
                        ->orWhere('device_serial', 'like', "%{$search}%");
                });
            })
            ->latest()
            ->paginate(20)
            ->withQueryString();

        $rawCounts = RepairJob::where('branch_id', $branchId)
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $counts = [
            'all' => (int) $rawCounts->sum(),
            'received' => (int) ($rawCounts['received'] ?? 0),
            'diagnosing' => (int) ($rawCounts['diagnosing'] ?? 0),
            'waiting_parts' => (int) ($rawCounts['waiting_parts'] ?? 0),
            'ready' => (int) ($rawCounts['ready'] ?? 0),
            'collected' => (int) ($rawCounts['collected'] ?? 0),
        ];

        return Inertia::render('Computer/Repairs', [
            'jobs' => $jobs,
            'counts' => $counts,
            'filters' => [
                'status' => $status ?: 'all',
                'search' => $search,
            ],
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureComputerTables();
        $user = $request->user();
        $tenantId = $user->tenant_id;

        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'customer_name' => ['required', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'device_type' => ['required', 'string', 'max:48'],
            'device_brand_model' => ['required', 'string', 'max:160'],
            'device_serial' => ['nullable', 'string', 'max:120'],
            'accessories_received' => ['nullable', 'string', 'max:255'],
            'reported_issue' => ['required', 'string', 'max:1000'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'advance_paid' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'promised_date' => ['nullable', 'date'],
        ]);

        $job = DB::transaction(function () use ($user, $data) {
            $nextSeq = RepairJob::whereDate('created_at', today())->lockForUpdate()->count() + 1;
            $jobNo = 'JOB-'.now()->format('ymd').'-'.str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);

            return RepairJob::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'customer_id' => $data['customer_id'] ?? null,
                'user_id' => $user->id,
                'job_no' => $jobNo,
                'customer_name' => $data['customer_name'],
                'customer_phone' => $data['customer_phone'] ?? null,
                'device_type' => $data['device_type'],
                'device_brand_model' => $data['device_brand_model'],
                'device_serial' => $data['device_serial'] ?? null,
                'accessories_received' => $data['accessories_received'] ?? null,
                'reported_issue' => $data['reported_issue'],
                'status' => 'received',
                'estimated_cost' => (float) ($data['estimated_cost'] ?? 0),
                'final_cost' => (float) ($data['estimated_cost'] ?? 0),
                'advance_paid' => (float) ($data['advance_paid'] ?? 0),
                'promised_date' => $data['promised_date'] ?? null,
            ]);
        });

        return back()->with('success', __('Repair job :no checked in.', ['no' => $job->job_no]));
    }

    public function update(Request $request, RepairJob $repair): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(RepairJob::STATUSES)],
            'diagnosis_notes' => ['nullable', 'string', 'max:1500'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'final_cost' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'advance_paid' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'promised_date' => ['nullable', 'date'],
        ]);

        $completedAt = $repair->completed_at;
        if (in_array($data['status'], ['ready', 'collected'], true) && ! $completedAt) {
            $completedAt = now();
        }

        $repair->update([
            'status' => $data['status'],
            'diagnosis_notes' => $data['diagnosis_notes'] ?? $repair->diagnosis_notes,
            'estimated_cost' => isset($data['estimated_cost']) ? (float) $data['estimated_cost'] : $repair->estimated_cost,
            'final_cost' => isset($data['final_cost']) ? (float) $data['final_cost'] : $repair->final_cost,
            'advance_paid' => isset($data['advance_paid']) ? (float) $data['advance_paid'] : $repair->advance_paid,
            'promised_date' => $data['promised_date'] ?? $repair->promised_date,
            'completed_at' => $completedAt,
        ]);

        return back()->with('success', __('Repair job :no updated.', ['no' => $repair->job_no]));
    }
}
