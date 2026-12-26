<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['invoice_design_id', 'tenant_id', 'user_id'])]
class InvoiceDesignGrant extends Model {}
