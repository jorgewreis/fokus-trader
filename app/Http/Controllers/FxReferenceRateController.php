<?php

namespace App\Http\Controllers;

use App\Services\MarketData\UsdBrlReferenceRate;
use Illuminate\Http\JsonResponse;

final class FxReferenceRateController extends Controller
{
    public function show(UsdBrlReferenceRate $rate): JsonResponse
    {
        $quote = $rate->current();

        return response()->json($quote, ($quote['available'] ?? false) ? 200 : 503);
    }
}
