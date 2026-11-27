<?php

namespace App\Models\Concerns;

use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Auth;

/**
 * JSONB trilingual fields ({"en": "...", "si": "...", "ta": "..."}) with fallback
 * order: requested locale -> tenant default locale -> English -> first non-empty.
 */
trait HasTranslations
{
    /**
     * @param  array<string, string|null>|null  $values
     */
    public static function translate(?array $values, ?string $locale = null): string
    {
        if (empty($values)) {
            return '';
        }

        $candidates = [
            $locale ?? App::getLocale(),
            Auth::user()?->tenant?->default_locale,
            'en',
        ];

        foreach ($candidates as $candidate) {
            if ($candidate && ! empty($values[$candidate])) {
                return $values[$candidate];
            }
        }

        return (string) collect($values)->filter()->first();
    }

    public function translated(string $attribute, ?string $locale = null): string
    {
        return static::translate($this->getAttribute($attribute), $locale);
    }
}
