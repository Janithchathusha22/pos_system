<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\SampleDataSeederService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SampleDataController extends Controller
{
    public function store(Request $request, SampleDataSeederService $seeder): RedirectResponse
    {
        $stats = $seeder->populateFor($request->user());

        return back()->with('success', __('Sample data loaded: :products product(s), :customers customer(s), :expenses expense(s), :extras workflow record(s).', [
            'products' => $stats['products'],
            'customers' => $stats['customers'],
            'expenses' => $stats['expenses'],
            'extras' => $stats['extras'],
        ]));
    }
}
