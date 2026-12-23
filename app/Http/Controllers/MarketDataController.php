<?php

namespace App\Http\Controllers;

use App\Services\MarketData\AlpacaMarketDataClient;
use DateTimeImmutable;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

final class MarketDataController extends Controller
{
    public function latestTrades(Request $request, AlpacaMarketDataClient $alpaca): JsonResponse
    {
        $symbols = $this->symbols((string) $request->query('symbols', 'AAPL'));
        if ($symbols === null) {
            return response()->json(['error' => 'Use 1 to 20 comma-separated US stock symbols.'], 422);
        }

        $cacheKey = 'alpaca:latest-trades:'.hash('sha256', implode(',', $symbols));
        $result = Cache::remember($cacheKey, now()->addSeconds(2), function () use ($alpaca, $symbols): array {
            $now = now('UTC');
            $trades = [];

            foreach ($alpaca->latestTrades($symbols) as $symbol => $trade) {
                $ageSeconds = max(0, $now->timestamp - (int) $trade['time']->format('U'));
                $trades[$symbol] = [
                    'price' => $trade['price'],
                    'size' => $trade['size'],
                    'time' => $trade['time']->format(DATE_ATOM),
                    'ageSeconds' => $ageSeconds,
                    'stale' => $ageSeconds > 30,
                    'source' => 'IEX',
                    'exchangeCode' => $trade['exchangeCode'],
                ];
            }

            return ['source' => 'IEX', 'trades' => $trades, 'receivedAt' => $now->toIso8601String()];
        });

        return response()->json($result);
    }

    public function minuteBars(Request $request, AlpacaMarketDataClient $alpaca): JsonResponse
    {
        $symbol = strtoupper(trim((string) $request->query('symbol', '')));
        $fromValue = $request->query('from');
        $toValue = $request->query('to');

        if (! $this->isValidSymbol($symbol) || ! is_string($fromValue) || ! is_string($toValue)) {
            return response()->json(['error' => 'Provide a valid symbol and ISO 8601 from/to timestamps.'], 422);
        }

        try {
            $from = new DateTimeImmutable($fromValue);
            $to = new DateTimeImmutable($toValue);
        } catch (Exception) {
            return response()->json(['error' => 'The candle timestamps are invalid.'], 422);
        }

        if ($from >= $to || ($to->getTimestamp() - $from->getTimestamp()) > 30 * 86400) {
            return response()->json(['error' => 'The candle range must be positive and at most 30 days.'], 422);
        }

        $cacheKey = 'alpaca:minute-bars:'.hash('sha256', $symbol.'|'.$from->format(DATE_ATOM).'|'.$to->format(DATE_ATOM));
        $result = Cache::remember($cacheKey, now()->addSeconds(30), function () use ($alpaca, $symbol, $from, $to): array {
            $bars = $alpaca->minuteBars([$symbol], $from, $to)[$symbol] ?? [];

            return [
                'symbol' => $symbol,
                'source' => 'IEX',
                'timeframe' => '1Min',
                'bars' => array_map(static fn ($bar): array => [
                    'time' => $bar->openTime->format(DATE_ATOM),
                    'open' => $bar->open,
                    'high' => $bar->high,
                    'low' => $bar->low,
                    'close' => $bar->close,
                    'volume' => $bar->volume,
                ], $bars),
            ];
        });

        return response()->json($result);
    }

    /** @return list<string>|null */
    private function symbols(string $input): ?array
    {
        $symbols = array_values(array_unique(array_map(
            static fn (string $symbol): string => strtoupper(trim($symbol)),
            explode(',', $input),
        )));

        foreach ($symbols as $symbol) {
            if (! $this->isValidSymbol($symbol)) {
                return null;
            }
        }

        return $symbols !== [] && count($symbols) <= 20 ? $symbols : null;
    }

    private function isValidSymbol(string $symbol): bool
    {
        return preg_match('/^[A-Z0-9][A-Z0-9.\-]{0,14}$/', $symbol) === 1;
    }
}
