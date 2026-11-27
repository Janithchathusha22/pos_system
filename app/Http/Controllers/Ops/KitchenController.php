<?php

namespace App\Http\Controllers\Ops;

use App\Http\Controllers\Controller;
use App\Models\KitchenOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Kitchen Display System: pending -> cooking -> ready -> served. The screen polls the feed every few seconds.
 */
class KitchenController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Ops/Kitchen');
    }

    public function feed(Request $request): JsonResponse
    {
        return response()->json([
            'orders' => KitchenOrder::with('table:id,name')
                ->where('branch_id', $request->user()->branch_id)
                ->where(fn ($q) => $q->whereIn('status', ['pending', 'cooking'])
                    ->orWhere(fn ($ready) => $ready->where('status', 'ready')->where('ready_at', '>=', now()->subMinutes(30))))
                ->orderBy('id')
                ->get(),
        ]);
    }

    public function update(Request $request, KitchenOrder $order): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::in(KitchenOrder::STATUSES)]]);

        $order->update([
            'status' => $data['status'],
            'ready_at' => $data['status'] === 'ready' ? now() : $order->ready_at,
        ]);

        return response()->json(['order' => $order]);
    }
}
