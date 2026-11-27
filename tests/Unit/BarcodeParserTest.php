<?php

namespace Tests\Unit;

use App\Services\Pos\BarcodeParser;
use PHPUnit\Framework\TestCase;

class BarcodeParserTest extends TestCase
{
    public function test_parses_weighed_scale_barcode_into_plu_and_kilograms(): void
    {
        $this->assertSame(['plu' => '00001', 'quantity' => 1.25], (new BarcodeParser)->parseWeighed('2000001012505'));
    }

    public function test_rejects_bad_check_digit_and_normal_barcodes(): void
    {
        $parser = new BarcodeParser;

        $this->assertNull($parser->parseWeighed('2000001012504'));
        $this->assertNull($parser->parseWeighed('4791111000011'));
    }
}
