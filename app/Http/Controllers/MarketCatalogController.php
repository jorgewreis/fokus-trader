<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

final class MarketCatalogController extends Controller
{
    public function index(): JsonResponse
    {
        $path = storage_path('app/private/market-catalog.json');
        if (! is_file($path)) {
            return response()->json([
                'status' => 'unavailable',
                'message' => 'O catálogo IEX ainda não foi atualizado.',
            ], 503);
        }

        $catalog = json_decode((string) file_get_contents($path), true);
        if (! is_array($catalog) || ($catalog['status'] ?? null) !== 'available') {
            return response()->json([
                'status' => 'unavailable',
                'message' => 'O catálogo IEX está indisponível.',
            ], 503);
        }

        return response()->json($catalog);
    }
}
