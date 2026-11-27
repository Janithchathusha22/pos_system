<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

class TranslationCompletenessTest extends TestCase
{
    public function test_sinhala_and_tamil_dictionaries_have_identical_keys_and_no_blank_values(): void
    {
        $sinhala = json_decode(file_get_contents(__DIR__.'/../../lang/si.json'), true, flags: JSON_THROW_ON_ERROR);
        $tamil = json_decode(file_get_contents(__DIR__.'/../../lang/ta.json'), true, flags: JSON_THROW_ON_ERROR);

        $this->assertSame([], array_values(array_diff(array_keys($sinhala), array_keys($tamil))), 'Keys missing in ta.json');
        $this->assertSame([], array_values(array_diff(array_keys($tamil), array_keys($sinhala))), 'Keys missing in si.json');
        $this->assertSame([], array_keys(array_filter([...$sinhala, ...$tamil], fn ($value) => trim($value) === '')));
    }
}
