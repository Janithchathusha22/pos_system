<?php

namespace App\Http\Controllers\Ops;

use App\Http\Controllers\Controller;
use App\Models\RestaurantTable;
use App\Services\Ops\KitchenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Restaurant floor map. A table's running order lives in `open_order` until it is billed at the terminal.
 */
class TableController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('Ops/Tables', [
            'tables' => RestaurantTable::where('branch_id', $request->user()->branch_id)->orderBy('zone')->orderBy('id')->get(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:32'],
            'zone' => ['nullable', 'string', 'max:32'],
            'seats' => ['nullable', 'integer', 'min:1', 'max:40'],
        ]);

        RestaurantTable::create([
            'branch_id' => $request->user()->branch_id,
            'name' => $data['name'],
            'zone' => $data['zone'] ?: 'Main',
            'seats' => $data['seats'] ?? 4,
        ]);

        return back()->with('success', __('Table added.'));
    }

    public function destroy(RestaurantTable $table): RedirectResponse
    {
        abort_if($table->status !== 'available', 422, __('Table has an open order.'));

        $table->delete();

        return back();
    }

    public function saveOrder(Request $request, RestaurantTable $table): JsonResponse
    {
        $data = $request->validate([
            'items' => ['present', 'array'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.kot_sent' => ['nullable', 'numeric', 'min:0'],
        ]);

        $items = $request->input('items');

        $table->update([
            'open_order' => $items === [] ? null : ['items' => $items, 'updated_at' => now()->toIso8601String()],
            'status' => $items === [] ? 'available' : 'occupied',
        ]);

        return response()->json(['table' => $table]);
    }

    /**
     * Sends the not-yet-fired quantities of kitchen items to the KDS and marks them as sent.
     */
    public function fireKot(Request $request, RestaurantTable $table, KitchenService $kitchen): JsonResponse
    {
        $items = collect($table->open_order['items'] ?? []);

        $toFire = $items
            ->filter(fn ($item) => ($item['send_to_kitchen'] ?? false) && (float) $item['quantity'] > (float) ($item['kot_sent'] ?? 0))
            ->map(fn ($item) => [
                'name' => $item['name'],
                'quantity' => round((float) $item['quantity'] - (float) ($item['kot_sent'] ?? 0), 3),
                'note' => $item['note'] ?? null,
            ])
            ->values();

        if ($toFire->isEmpty()) {
            return response()->json(['message' => __('Nothing new to send to the kitchen.')], 422);
        }

        $order = $kitchen->createTicket($table->tenant_id, $table->branch_id, $request->user()->id, $table->id, 'dine_in', $toFire->all(), $table->name);

        $table->update([
            'open_order' => [
                ...$table->open_order,
                'items' => $items->map(fn ($item) => ($item['send_to_kitchen'] ?? false) ? [...$item, 'kot_sent' => (float) $item['quantity']] : $item)->all(),
            ],
        ]);

        return response()->json(['kot' => $order, 'table' => $table->fresh()]);
    }
}
