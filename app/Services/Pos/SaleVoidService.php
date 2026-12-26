<?php

namespace App\Services\Pos;

use App\Events\SaleVoided;
use App\Models\Sale;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Voids require a manager / owner PIN; the approving manager is recorded for the audit trail.
 */
class SaleVoidService
{
    public function void(Sale $sale, User $requestedBy, string $managerPin, string $reason): Sale
    {
        if ($sale->status !== 'completed') {
            throw ValidationException::withMessages(['sale' => __('Only completed sales can be voided.')]);
        }

        $approver = $requestedBy->isManager() && $requestedBy->pinMatches($managerPin)
            ? $requestedBy
            : User::query()
                ->where('tenant_id', $requestedBy->tenant_id)
                ->role(['owner', 'manager'])
                ->get()
                ->first(fn (User $manager) => $manager->pinMatches($managerPin));

        if ($approver === null) {
            throw ValidationException::withMessages(['pin' => __('Invalid manager PIN.')]);
        }

        return DB::transaction(function () use ($sale, $approver, $reason, $requestedBy): Sale {
            $sale->update([
                'status' => 'voided',
                'voided_by' => $approver->id,
                'void_reason' => $reason,
                'voided_at' => now(),
            ]);

            SaleVoided::dispatch($sale->load('items', 'payments'));

            AuditLogger::record(
                'sale.voided',
                "Voided invoice {$sale->invoice_no} (Total: {$sale->total}) — Reason: {$reason}",
                ['invoice_no' => $sale->invoice_no, 'total' => (float) $sale->total, 'approved_by' => $approver->name, 'reason' => $reason],
                'danger',
                'sale',
                $sale->id,
                $requestedBy,
            );

            return $sale;
        });
    }
}
