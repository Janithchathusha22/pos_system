<?php

namespace App\Services\Computer;

use App\Models\Product;

class PcCompatibilityService
{
    /**
     * Evaluate selected PC rig slots for TDP wattage, PSU headroom, and socket/RAM compatibility.
     *
     * @param  array<int, array{slot: string, product: Product, quantity: float|int}>  $selections
     * @return array{estimated_wattage: int, psu_capacity: int, recommended_psu: int, warnings: array<int, string>}
     */
    public function analyze(array $selections): array
    {
        $bySlot = [];
        $drawWattage = 0;
        $psuCapacity = 0;

        foreach ($selections as $entry) {
            $slot = $entry['slot'];
            /** @var Product $product */
            $product = $entry['product'];
            $qty = max(1, (int) ($entry['quantity'] ?? 1));
            $meta = is_array($product->meta) ? $product->meta : [];
            $watts = (int) ($meta['wattage'] ?? 0);

            $bySlot[$slot] = $product;

            if ($slot === 'psu') {
                $psuCapacity = max($psuCapacity, $watts);
            } else {
                $drawWattage += ($watts * $qty);
            }
        }

        // Add ~40W baseline system board/fan overhead when core parts are selected.
        $hasCoreParts = isset($bySlot['cpu']) || isset($bySlot['motherboard']) || isset($bySlot['gpu']);
        $estimatedWattage = $hasCoreParts ? $drawWattage + 40 : $drawWattage;
        $recommendedPsu = $estimatedWattage > 0
            ? (int) (ceil(($estimatedWattage * 1.25) / 50) * 50)
            : 0;

        $warnings = [];

        if (isset($bySlot['cpu'], $bySlot['motherboard'])) {
            $cpuSocket = strtoupper(trim((string) ($bySlot['cpu']->meta['socket'] ?? '')));
            $boardSocket = strtoupper(trim((string) ($bySlot['motherboard']->meta['socket'] ?? '')));

            if ($cpuSocket !== '' && $boardSocket !== '' && $cpuSocket !== $boardSocket) {
                $warnings[] = "Socket mismatch: CPU uses {$cpuSocket} while Motherboard is {$boardSocket}.";
            }
        }

        if (isset($bySlot['ram'], $bySlot['motherboard'])) {
            $ramType = strtoupper(trim((string) ($bySlot['ram']->meta['ram_type'] ?? '')));
            $boardRam = strtoupper(trim((string) ($bySlot['motherboard']->meta['ram_type'] ?? '')));

            if ($ramType !== '' && $boardRam !== '' && $ramType !== $boardRam) {
                $warnings[] = "Memory mismatch: RAM is {$ramType} while Motherboard requires {$boardRam}.";
            }
        }

        if ($psuCapacity > 0 && $estimatedWattage > 0) {
            if ($psuCapacity < $estimatedWattage) {
                $warnings[] = "PSU underpowered: {$psuCapacity}W PSU selected for {$estimatedWattage}W estimated load (recommend {$recommendedPsu}W+).";
            } elseif ($psuCapacity < $recommendedPsu) {
                $warnings[] = "Tight PSU headroom: {$psuCapacity}W PSU selected; {$recommendedPsu}W+ recommended for 25% peak headroom.";
            }
        }

        return [
            'estimated_wattage' => $estimatedWattage,
            'psu_capacity' => $psuCapacity,
            'recommended_psu' => $recommendedPsu,
            'warnings' => $warnings,
        ];
    }
}
