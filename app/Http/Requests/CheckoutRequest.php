<?php

namespace App\Http\Requests;

use App\Models\Payment;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->branch_id !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return static::saleRules('');
    }

    /**
     * Shared by single checkout and offline batch sync (`sales.*.` prefix).
     *
     * @return array<string, mixed>
     */
    public static function saleRules(string $prefix): array
    {
        return [
            $prefix.'idempotency_key' => ['required', 'uuid'],
            $prefix.'items' => ['required', 'array', 'min:1'],
            $prefix.'items.*.product_id' => ['nullable', 'integer', 'required_without:'.$prefix.'items.*.custom_name'],
            $prefix.'items.*.custom_name' => ['nullable', 'string', 'max:160', 'required_without:'.$prefix.'items.*.product_id'],
            $prefix.'items.*.variant_id' => ['nullable', 'integer'],
            $prefix.'items.*.unit_id' => ['nullable', 'integer'],
            $prefix.'items.*.product_batch_id' => ['nullable', 'integer'],
            $prefix.'items.*.sold_unit_type' => ['nullable', Rule::in(['box', 'card', 'unit'])],
            $prefix.'items.*.dosage_instruction_json' => ['nullable', 'array'],
            $prefix.'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            $prefix.'items.*.price' => ['nullable', 'numeric', 'min:0'],
            $prefix.'items.*.discount' => ['nullable', 'numeric', 'min:0'],
            $prefix.'items.*.serials' => ['nullable', 'array'],
            $prefix.'items.*.serials.*' => ['string', 'max:64'],
            $prefix.'items.*.note' => ['nullable', 'string', 'max:160'],
            $prefix.'payments' => ['required', 'array', 'min:1'],
            $prefix.'payments.*.method' => ['required', Rule::in(Payment::METHODS)],
            $prefix.'payments.*.amount' => ['required', 'numeric', 'min:0'],
            $prefix.'payments.*.reference' => ['nullable', 'string', 'max:64'],
            $prefix.'payments.*.cheque_no' => ['nullable', 'string', 'max:64'],
            $prefix.'payments.*.bank_name' => ['nullable', 'string', 'max:120'],
            $prefix.'payments.*.cheque_date' => ['nullable', 'date'],
            $prefix.'discount' => ['nullable', 'numeric', 'min:0'],
            $prefix.'discount_pin' => ['nullable', 'string', 'max:12'],
            $prefix.'customer_id' => ['nullable', 'integer'],
            $prefix.'sales_rep_id' => ['nullable', 'integer'],
            $prefix.'meter_reading' => ['nullable', 'string', 'max:40'],
            $prefix.'next_meter_reading' => ['nullable', 'string', 'max:40'],
            $prefix.'prescription_id' => ['nullable', 'integer'],
            $prefix.'prescription' => ['nullable', 'array'],
            $prefix.'prescription.doctor_id' => ['nullable', 'integer'],
            $prefix.'prescription.doctor_name_manual' => ['nullable', 'string', 'max:120'],
            $prefix.'prescription.slmc_no' => ['nullable', 'string', 'max:40'],
            $prefix.'prescription.image_path' => ['nullable', 'string', 'max:255'],
            $prefix.'prescription.notes' => ['nullable', 'string', 'max:500'],
            $prefix.'order_type' => ['nullable', Rule::in(['retail', 'dine_in', 'takeaway', 'delivery'])],
            $prefix.'restaurant_table_id' => ['nullable', 'integer'],
            $prefix.'pc_build_quote_id' => ['nullable', 'integer'],
            $prefix.'repair_job_id' => ['nullable', 'integer'],
            $prefix.'vehicle_rental_id' => ['nullable', 'integer'],
            $prefix.'gym_member_id' => ['nullable', 'integer'],
            $prefix.'clinic_appointment_id' => ['nullable', 'integer'],
            $prefix.'salon_appointment_id' => ['nullable', 'integer'],
            $prefix.'service_charge' => ['nullable', 'boolean'],
            $prefix.'offline_ref' => ['nullable', 'string', 'max:64'],
            $prefix.'created_at' => ['nullable', 'date'],
            $prefix.'locale' => ['nullable', Rule::in(['en', 'si', 'ta'])],
            $prefix.'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
