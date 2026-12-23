<?php

namespace App\Http\Controllers;

use App\Services\MarketData\AlpacaMarketClockClient;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

final class MarketSessionController extends Controller
{
    public function status(AlpacaMarketClockClient $alpaca): JsonResponse
    {
        $result = Cache::remember('alpaca:market-clock', now()->addSeconds(15), function () use ($alpaca): array {
            try {
                $clock = $alpaca->clock();

                $session = [
                    'status' => $clock['isOpen'] ? 'open' : 'closed',
                    'session' => $clock['isOpen'] ? 'regular' : 'unknown',
                    'scope' => 'regular',
                    'timestamp' => $clock['timestamp']->format(DATE_ATOM),
                    'nextOpen' => $clock['nextOpen']->format(DATE_ATOM),
                    'nextClose' => $clock['nextClose']->format(DATE_ATOM),
                ];

                return [
                    'source' => 'Alpaca Trading API',
                    'timezone' => 'America/New_York',
                    'exchanges' => [
                        'NYSE' => $session,
                        'Nasdaq' => $session,
                    ],
                ];
            } catch (Exception) {
                return [
                    'source' => 'Alpaca Trading API',
                    'timezone' => 'America/New_York',
                    'status' => 'unknown',
                    'exchanges' => [
                        'NYSE' => ['status' => 'unknown', 'session' => 'unknown', 'scope' => 'regular'],
                        'Nasdaq' => ['status' => 'unknown', 'session' => 'unknown', 'scope' => 'regular'],
                    ],
                ];
            }
        });

        return response()->json($result);
    }
}
