<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\CashShift;
use App\Services\Pos\ShiftService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ShiftController extends Controller
{
    public function __construct(private ShiftService $shifts) {}

    /**
     * Current shift with live X report, plus recent closed shifts (Z reports).
     */
    public function show(Request $request): Response
    {
        $current = $this->shifts->current($request->user());

        return Inertia::render('Pos/Shift', [
            'shift' => $current,
            'report' => $current ? $this->shifts->report($current) : null,
            'history' => CashShift::with('user:id,name')
                ->where('branch_id', $request->user()->branch_id)
                ->whereNotNull('closed_at')
                ->when(! $request->user()->isManager(), fn ($q) => $q->where('user_id', $request->user()->id))
                ->latest('closed_at')
                ->limit(15)
                ->get(),
        ]);
    }

    public function open(Request $request): RedirectResponse
    {
        $data = $request->validate(['opening_float' => ['required', 'numeric', 'min:0']]);

        $this->shifts->open($request->user(), (float) $data['opening_float']);

        return back()->with('success', __('Shift opened.'));
    }

    public function cash(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'direction' => ['required', 'in:in,out'],
            'amount' => ['required', 'numeric', 'gt:0'],
        ]);

        $shift = $this->shifts->current($request->user());
        abort_if($shift === null, 422, __('No open shift.'));

        $this->shifts->recordCashMovement($shift, $data['direction'], (float) $data['amount']);

        return back()->with('success', __('Cash movement recorded.'));
    }

    public function close(Request $request): RedirectResponse
    {
        $data = $request->validate(['counted_cash' => ['required', 'numeric', 'min:0']]);

        $shift = $this->shifts->current($request->user());
        abort_if($shift === null, 422, __('No open shift.'));

        $this->shifts->close($shift, (float) $data['counted_cash']);

        return redirect()->route('pos.shift.report', $shift)->with('success', __('Shift closed. Z report generated.'));
    }

    public function report(Request $request, CashShift $shift): Response
    {
        abort_unless($request->user()->isManager() || $shift->user_id === $request->user()->id, 403);

        return Inertia::render('Pos/ZReport', [
            'shift' => $shift->load('user:id,name'),
            'report' => $shift->summary ?? $this->shifts->report($shift),
        ]);
    }
}
