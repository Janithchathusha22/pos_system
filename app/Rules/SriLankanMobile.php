<?php

namespace App\Rules;

use App\Services\Sms\SmsService;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class SriLankanMobile implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || SmsService::normalizePhone($value) === null) {
            $fail(__('Enter a Sri Lankan mobile number, for example 077 123 4567.'));
        }
    }
}
