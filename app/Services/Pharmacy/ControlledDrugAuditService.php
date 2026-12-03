<?php

namespace App\Services\Pharmacy;

use App\Models\ControlledDrugLog;
use App\Models\Prescription;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\User;

/**
 * Records NMRA-compliant Schedule II-B controlled drug dispensing logs.
 */
class ControlledDrugAuditService
{
    public function recordForSale(Sale $sale, ?Prescription $prescription, User $user): void
    {
        $sale->loadMissing('items.product', 'items.batch', 'customer');
        $prescription?->loadMissing('doctor', 'patient');

        $patient = $prescription?->patient ?? $sale->customer;
        $doctorName = $prescription?->doctor?->name ?? $prescription?->doctor_name_manual;
        $slmcNo = $prescription?->slmc_no ?? $prescription?->doctor?->slmc_reg_no;

        foreach ($sale->items as $item) {
            /** @var SaleItem $item */
            /** @var Product|null $product */
            $product = $item->product;

            if ($product === null || $product->drug_schedule !== 'controlled') {
                continue;
            }

            ControlledDrugLog::create([
                'tenant_id' => $sale->tenant_id,
                'branch_id' => $sale->branch_id,
                'sale_id' => $sale->id,
                'sale_item_id' => $item->id,
                'prescription_id' => $prescription?->id,
                'product_id' => $product->id,
                'product_batch_id' => $item->product_batch_id,
                'patient_name' => $patient?->name,
                'patient_phone' => $patient?->phone,
                'patient_nic' => $patient?->nic_no,
                'doctor_name' => $doctorName,
                'slmc_no' => $slmcNo,
                'batch_no' => $item->batch?->batch_no ?? ($item->allocations[0]['batch_no'] ?? null),
                'qty_in_base_units' => (float) ($item->deducted_base_qty ?: $item->quantity),
                'unit_label' => "{$item->quantity} {$item->unit_name}",
                'dispensed_by' => $user->id,
                'dispensed_at' => $sale->created_at ?? now(),
            ]);
        }
    }
}
