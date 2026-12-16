<?php

namespace Tests\Feature;

use App\Models\ClinicAppointment;
use App\Models\ClinicConsultation;
use App\Models\Doctor;
use App\Models\DoctorSession;
use App\Models\SalonAppointment;
use App\Models\SalonStylist;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ClinicAndSalonSuiteTest extends TestCase
{
    use RefreshDatabase;

    public function test_clinic_channeling_queue_public_booking_consultation_and_pos_checkout(): void
    {
        $tenant = Tenant::factory()->create([
            'name' => 'Aspire Medical Clinic',
            'industry' => 'clinic',
            'features' => ['clinic', 'pharmacy', 'batches', 'multi_unit', 'credit_ledger'],
        ]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $this->actingAs($owner);

        $this->post(route('clinic.doctors.store'), [
            'name' => 'Dr. Asiri Indrajith',
            'slmc_reg_no' => 'SLMC-24810',
            'specialization' => 'Consultant Physician',
            'phone' => '0772211334',
        ])->assertRedirect();

        $doctor = Doctor::where('tenant_id', $tenant->id)->firstOrFail();

        $this->post(route('clinic.sessions.store'), [
            'doctor_id' => $doctor->id,
            'title' => 'Evening OPD Channeling',
            'session_date' => today()->toDateString(),
            'start_time' => '16:30',
            'end_time' => '19:30',
            'room_no' => 'Room 01',
            'doctor_fee' => 2000,
            'clinic_fee' => 500,
            'max_tokens' => 2,
        ])->assertRedirect();

        $session = DoctorSession::where('tenant_id', $tenant->id)->firstOrFail();

        // Book Token #1 at counter
        $this->post(route('clinic.appointments.store'), [
            'doctor_session_id' => $session->id,
            'patient_name' => 'Nethmi Perera',
            'patient_phone' => '0771112233',
            'patient_age' => 29,
            'patient_gender' => 'female',
            'check_in_now' => true,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $appt1 = ClinicAppointment::where('doctor_session_id', $session->id)->where('token_no', 1)->firstOrFail();
        $this->assertSame('checked_in', $appt1->status);
        $this->assertStringStartsWith('M', $appt1->patient_code);
        $this->assertSame('2500.00', (string) $appt1->total_fee);

        // Book Token #2 via public online portal
        auth()->logout();
        $this->get(route('clinic.book.show', ['tenant' => $tenant->id]))->assertOk();
        $this->post(route('clinic.book.store', ['tenant' => $tenant->id]), [
            'doctor_session_id' => $session->id,
            'patient_name' => 'Kavin Silva',
            'patient_phone' => '0719998877',
            'patient_age' => 35,
            'patient_gender' => 'male',
        ])->assertRedirect(route('clinic.book.show', ['tenant' => $tenant->id]));

        $appt2 = ClinicAppointment::withoutGlobalScopes()->where('doctor_session_id', $session->id)->where('token_no', 2)->firstOrFail();
        $this->assertSame('online', $appt2->source);

        // Max tokens = 2 -> Token #3 must be rejected
        $this->post(route('clinic.book.store', ['tenant' => $tenant->id]), [
            'doctor_session_id' => $session->id,
            'patient_name' => 'Extra Patient',
            'patient_phone' => '0760000000',
        ])->assertSessionHasErrors('doctor_session_id');

        // Re-login to record Consultation and Bill Token #1 in POS
        $this->actingAs($owner);

        $this->post(route('clinic.consultations.store'), [
            'clinic_appointment_id' => $appt1->id,
            'doctor_id' => $doctor->id,
            'customer_id' => $appt1->customer_id,
            'patient_name' => $appt1->patient_name,
            'vitals' => ['bp' => '120/80', 'temp_c' => '37.0', 'pulse' => '75', 'weight_kg' => '55'],
            'diagnosis' => 'Seasonal Viral Fever',
            'medications' => [
                ['name' => 'Paracetamol 500mg', 'dosage' => '1-1-1 After Meal', 'duration' => '3 days'],
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertDatabaseHas('clinic_consultations', [
            'clinic_appointment_id' => $appt1->id,
            'diagnosis' => 'Seasonal Viral Fever',
        ]);
        $this->assertSame('completed', $appt1->fresh()->status);

        // POS Auto-linking for channeling fee (with 0 pre-existing catalog products)
        $this->postJson(route('pos.sales.store'), [
            'idempotency_key' => (string) Str::uuid(),
            'clinic_appointment_id' => $appt1->id,
            'customer_id' => $appt1->customer_id,
            'items' => [
                ['product_id' => null, 'custom_name' => 'Channeling #1 · Dr. Asiri Indrajith', 'quantity' => 1, 'price' => 2500],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 2500],
            ],
        ])->assertCreated();

        $freshAppt1 = $appt1->fresh();
        $this->assertSame('paid', $freshAppt1->payment_status);
        $this->assertNotNull($freshAppt1->sale_id);
        $this->assertSame(1, ClinicConsultation::count());
    }

    public function test_salon_booking_double_book_guard_public_portal_and_pos_checkout(): void
    {
        $tenant = Tenant::factory()->create([
            'name' => 'Aura Hair & Bridal Salon',
            'industry' => 'salon',
            'features' => ['salon', 'loyalty', 'credit_ledger'],
        ]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $this->actingAs($owner);

        $this->post(route('salon.stylists.store'), [
            'name' => 'Dilini Jayawardena',
            'phone' => '0774455667',
            'specialty' => 'Bridal & Facial',
            'commission_rate' => 25,
            'working_hours' => '09:00 - 19:00',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $stylist = SalonStylist::where('tenant_id', $tenant->id)->firstOrFail();
        $date = today()->addDay()->toDateString();

        // Book 10:00 (60m => 10:00 - 11:00)
        $this->post(route('salon.appointments.store'), [
            'salon_stylist_id' => $stylist->id,
            'client_name' => 'Ama Perera',
            'client_phone' => '0775551122',
            'service_name' => 'Gold Glow Facial',
            'appointment_date' => $date,
            'start_time' => '10:00',
            'duration_minutes' => 60,
            'price' => 4500,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $booking1 = SalonAppointment::where('tenant_id', $tenant->id)->firstOrFail();
        $this->assertSame('11:00', $booking1->end_time);
        $this->assertSame('1125.00', (string) $booking1->commission_amount);

        // Overlapping slot 10:30 for same stylist MUST fail
        $this->post(route('salon.appointments.store'), [
            'salon_stylist_id' => $stylist->id,
            'client_name' => 'Overlap Client',
            'client_phone' => '0770001111',
            'service_name' => 'Haircut',
            'appointment_date' => $date,
            'start_time' => '10:30',
            'duration_minutes' => 45,
            'price' => 1800,
        ])->assertSessionHasErrors('start_time');

        // Public portal non-overlapping slot 14:00 succeeds
        auth()->logout();
        $this->get(route('salon.book.show', ['tenant' => $tenant->id]))->assertOk();
        $this->post(route('salon.book.store', ['tenant' => $tenant->id]), [
            'salon_stylist_id' => $stylist->id,
            'client_name' => 'Sasha Silva',
            'client_phone' => '0712223344',
            'service_name' => 'Keratin Treatment',
            'appointment_date' => $date,
            'start_time' => '14:00',
            'duration_minutes' => 90,
            'price' => 12000,
        ])->assertRedirect(route('salon.book.show', ['tenant' => $tenant->id]));

        $this->assertSame(2, SalonAppointment::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());

        // Bill Booking #1 in POS
        $this->actingAs($owner);
        $this->postJson(route('pos.sales.store'), [
            'idempotency_key' => (string) Str::uuid(),
            'salon_appointment_id' => $booking1->id,
            'customer_id' => $booking1->customer_id,
            'items' => [
                ['product_id' => null, 'custom_name' => 'Gold Glow Facial', 'quantity' => 1, 'price' => 4500],
            ],
            'payments' => [
                ['method' => 'card', 'amount' => 4500],
            ],
        ])->assertCreated();

        $fresh = $booking1->fresh();
        $this->assertSame('paid', $fresh->payment_status);
        $this->assertSame('completed', $fresh->status);
        $this->assertNotNull($fresh->sale_id);
    }
}
