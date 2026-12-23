<?php

namespace App\Http\Controllers;

use App\MarketData\Candle;
use App\MarketData\CandleAggregator;
use App\Services\MarketData\AlpacaMarketDataClient;
use App\Services\MarketData\AlpacaMarketCalendarClient;
use DateTimeImmutable;
use DateTimeZone;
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

            $stream = $this->streamSnapshot();
            $streamTrades = is_array($stream['latestTrades'] ?? null) ? $stream['latestTrades'] : [];
            $missingSymbols = [];

            foreach ($symbols as $symbol) {
                $streamTrade = $streamTrades[$symbol] ?? null;
                if (! is_array($streamTrade) || ! isset($streamTrade['price'], $streamTrade['time']) || ! is_numeric($streamTrade['price'])) {
                    $missingSymbols[] = $symbol;
                    continue;
                }

                try {
                    $time = new DateTimeImmutable((string) $streamTrade['time']);
                } catch (Exception) {
                    $missingSymbols[] = $symbol;
                    continue;
                }

                $trades[$symbol] = $this->formatTrade(
                    (float) $streamTrade['price'],
                    (int) ($streamTrade['size'] ?? 0),
                    $time,
                    (string) ($streamTrade['exchangeCode'] ?? ''),
                    $now,
                    'websocket',
                );
            }

            if ($missingSymbols !== []) {
                foreach ($alpaca->latestTrades($missingSymbols) as $symbol => $trade) {
                    $trades[$symbol] = $this->formatTrade(
                        $trade['price'],
                        $trade['size'],
                        $trade['time'],
                        $trade['exchangeCode'],
                        $now,
                        'rest',
                    );
                }
            }

            return [
                'source' => 'IEX',
                'streamStatus' => $stream['status'] ?? 'unavailable',
                'streamReceivedAt' => $stream['receivedAt'] ?? null,
                'trades' => $trades,
                'currentCandles' => $this->currentStreamCandles($symbols, $stream, $now),
                'receivedAt' => $now->toIso8601String(),
            ];
        });

        return response()->json($result);
    }

    public function minuteBars(Request $request, AlpacaMarketDataClient $alpaca, AlpacaMarketCalendarClient $calendarClient, CandleAggregator $aggregator): JsonResponse
    {
        $symbol = strtoupper(trim((string) $request->query('symbol', '')));
        $interval = filter_var($request->query('interval', '1'), FILTER_VALIDATE_INT);
        $fromValue = $request->query('from');
        $toValue = $request->query('to');

        if (! $this->isValidSymbol($symbol) || ! in_array($interval, [1, 2, 5, 15], true) || ! is_string($fromValue) || ! is_string($toValue)) {
            return response()->json(['error' => 'Provide a valid symbol, interval (1, 2, 5, 15) and ISO 8601 from/to timestamps.'], 422);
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

        $cacheKey = 'alpaca:minute-bars:'.hash('sha256', $symbol.'|'.$interval.'|'.$from->format(DATE_ATOM).'|'.$to->format(DATE_ATOM));
        $calendarKey = 'alpaca:calendar:v2:'.hash('sha256', $from->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d').'|'.$to->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d'));
        $result = Cache::remember($cacheKey, now()->addSeconds(5), function () use ($alpaca, $calendarClient, $aggregator, $symbol, $from, $to, $interval, $calendarKey): array {
            $sessions = Cache::remember($calendarKey, now()->addHours(6), fn (): array => $calendarClient->sessions($from, $to));
            $bars = $alpaca->minuteBars([$symbol], $from, $to)[$symbol] ?? [];
            $streamBar = $this->latestStreamBar($symbol, $from, $to);
            if ($streamBar !== null) {
                $bars = array_values(array_filter(
                    $bars,
                    static fn (Candle $bar): bool => $bar->openTime->getTimestamp() !== $streamBar->openTime->getTimestamp(),
                ));
                $bars[] = $streamBar;
                usort($bars, static fn (Candle $left, Candle $right): int => $left->openTime <=> $right->openTime);
            }
            $formingBar = $this->formingStreamBar($symbol, $bars, $from, $to, $interval, $sessions);
            $bars = $this->aggregateRegularSessionBars($bars, $aggregator, $interval, $sessions);

            return [
                'symbol' => $symbol,
                'source' => 'IEX',
                'timeframe' => $interval.'Min',
                'bars' => array_map(static fn ($bar): array => [
                    'time' => $bar->openTime->format(DATE_ATOM),
                    'open' => $bar->open,
                    'high' => $bar->high,
                    'low' => $bar->low,
                    'close' => $bar->close,
                    'volume' => $bar->volume,
                ], $bars),
                'formingBar' => $formingBar === null ? null : [
                    'time' => $formingBar->openTime->format(DATE_ATOM),
                    'open' => $formingBar->open,
                    'high' => $formingBar->high,
                    'low' => $formingBar->low,
                    'close' => $formingBar->close,
                    'volume' => $formingBar->volume,
                    'forming' => true,
                    'source' => 'IEX',
                ],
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

    /** @param list<Candle> $candles
     *  @return list<Candle>
     */
    private function aggregateRegularSessionBars(array $candles, CandleAggregator $aggregator, int $interval, array $calendar): array
    {
        $timezone = new DateTimeZone('America/New_York');
        $byDate = [];

        foreach ($candles as $candle) {
            $localTime = $candle->openTime->setTimezone($timezone);
            $session = $calendar[$localTime->format('Y-m-d')] ?? null;
            if (! is_array($session) || ! is_string($session['open'] ?? null) || ! is_string($session['close'] ?? null)
                || $candle->openTime < new DateTimeImmutable($session['open']) || $candle->openTime >= new DateTimeImmutable($session['close'])) {
                continue;
            }
            $byDate[$localTime->format('Y-m-d')][] = $candle;
        }

        $result = [];
        foreach ($byDate as $date => $sessionCandles) {
            $sessionOpen = new DateTimeImmutable($calendar[$date]['open']);
            array_push($result, ...$aggregator->aggregate($sessionCandles, $sessionOpen, $interval));
        }

        usort($result, static fn (Candle $left, Candle $right): int => $left->openTime <=> $right->openTime);

        return $result;
    }

    /** @return array<string, mixed> */
    private function streamSnapshot(): array
    {
        $path = storage_path('app/private/alpaca-iex-stream.json');
        if (! is_file($path)) {
            return [];
        }

        $snapshot = json_decode((string) file_get_contents($path), true);

        return is_array($snapshot) ? $snapshot : [];
    }

    private function latestStreamBar(string $symbol, DateTimeImmutable $from, DateTimeImmutable $to): ?Candle
    {
        $snapshot = $this->streamSnapshot();
        $bar = $snapshot['latestBars'][$symbol] ?? null;
        if (($snapshot['source'] ?? null) !== 'IEX' || ! is_array($bar)
            || ! is_string($bar['time'] ?? null)
            || ! $this->hasValidStreamBar($bar)) {
            return null;
        }

        try {
            $openTime = new DateTimeImmutable($bar['time']);
            if ($openTime < $from || $openTime > $to) {
                return null;
            }

            return new Candle(
                openTime: $openTime,
                open: (float) $bar['open'],
                high: (float) $bar['high'],
                low: (float) $bar['low'],
                close: (float) $bar['close'],
                volume: (float) $bar['volume'],
            );
        } catch (Exception) {
            return null;
        }
    }

    /** @param array<string, mixed> $bar */
    private function hasValidStreamBar(array $bar): bool
    {
        foreach (['open', 'high', 'low', 'close', 'volume'] as $field) {
            if (! isset($bar[$field]) || ! is_numeric($bar[$field])) {
                return false;
            }
        }

        return true;
    }

    /** @param list<string> $symbols
     *  @param array<string, mixed> $snapshot
     *  @return array<string, array<string, mixed>>
     */
    private function currentStreamCandles(array $symbols, array $snapshot, \Illuminate\Support\Carbon $now): array
    {
        if (($snapshot['source'] ?? null) !== 'IEX' || ($snapshot['status'] ?? null) !== 'connected'
            || ! is_array($snapshot['currentCandles'] ?? null)) {
            return [];
        }

        $result = [];
        foreach ($symbols as $symbol) {
            $candle = $snapshot['currentCandles'][$symbol] ?? null;
            if (! is_array($candle) || ($candle['source'] ?? null) !== 'IEX'
                || ! is_string($candle['time'] ?? null) || ! is_string($candle['lastTradeTime'] ?? null)
                || ! $this->hasValidStreamBar($candle)) {
                continue;
            }

            try {
                $ageSeconds = max(0, $now->timestamp - (new DateTimeImmutable($candle['lastTradeTime']))->getTimestamp());
            } catch (Exception) {
                continue;
            }

            $result[$symbol] = [...$candle, 'ageSeconds' => $ageSeconds, 'stale' => $ageSeconds > 30];
        }

        return $result;
    }

    /** @param list<Candle> $minuteBars */
    private function formingStreamBar(string $symbol, array $minuteBars, DateTimeImmutable $from, DateTimeImmutable $to, int $interval, array $calendar): ?Candle
    {
        $snapshot = $this->streamSnapshot();
        $bar = $snapshot['currentCandles'][$symbol] ?? null;
        if (($snapshot['source'] ?? null) !== 'IEX' || ($snapshot['status'] ?? null) !== 'connected'
            || ! is_array($bar) || ($bar['source'] ?? null) !== 'IEX' || ($bar['complete'] ?? false) !== true
            || ! is_string($bar['time'] ?? null) || ! is_string($bar['lastTradeTime'] ?? null)
            || ! $this->hasValidStreamBar($bar)) {
            return null;
        }

        try {
            $current = new Candle(
                openTime: new DateTimeImmutable($bar['time']),
                open: (float) $bar['open'],
                high: (float) $bar['high'],
                low: (float) $bar['low'],
                close: (float) $bar['close'],
                volume: (float) $bar['volume'],
            );
            $lastTradeTime = new DateTimeImmutable($bar['lastTradeTime']);
        } catch (Exception) {
            return null;
        }

        $now = now('UTC');
        $localTime = $current->openTime->setTimezone(new DateTimeZone('America/New_York'));
        $session = $calendar[$localTime->format('Y-m-d')] ?? null;
        if (! is_array($session) || ! is_string($session['open'] ?? null) || ! is_string($session['close'] ?? null)) {
            return null;
        }
        $currentMinute = intdiv($now->timestamp, 60) * 60;
        $sessionOpen = new DateTimeImmutable($session['open']);
        $sessionClose = new DateTimeImmutable($session['close']);
        if ($current->openTime < $from || $current->openTime > $to
            || $current->openTime->getTimestamp() !== $currentMinute
            || $lastTradeTime < $now->subSeconds(30)
            || ! is_array($session) || $current->openTime < $sessionOpen || $current->openTime >= $sessionClose) {
            return null;
        }

        $date = $localTime->format('Y-m-d');
        $minuteOffset = intdiv($current->openTime->getTimestamp() - $sessionOpen->getTimestamp(), 60);
        $groupStartOffset = intdiv($minuteOffset, $interval) * $interval;
        $groupStart = $sessionOpen->modify('+'.$groupStartOffset.' minutes');
        if ($minuteOffset >= $groupStartOffset + $interval) {
            return null;
        }

        $group = [];
        foreach ($minuteBars as $minuteBar) {
            $barLocalTime = $minuteBar->openTime->setTimezone(new DateTimeZone('America/New_York'));
            if ($barLocalTime->format('Y-m-d') !== $date) {
                continue;
            }
            $offset = intdiv($minuteBar->openTime->getTimestamp() - $sessionOpen->getTimestamp(), 60);
            if ($offset >= $groupStartOffset && $offset <= $minuteOffset) {
                $group[$offset] = $minuteBar;
            }
        }
        $group[$minuteOffset] = $current;
        ksort($group);

        for ($offset = $groupStartOffset; $offset <= $minuteOffset; $offset++) {
            if (! isset($group[$offset])) {
                return null;
            }
        }

        $candles = array_values($group);

        return new Candle(
            openTime: $groupStart,
            open: $candles[0]->open,
            high: max(array_map(static fn (Candle $candle): float => $candle->high, $candles)),
            low: min(array_map(static fn (Candle $candle): float => $candle->low, $candles)),
            close: $current->close,
            volume: array_sum(array_map(static fn (Candle $candle): float => $candle->volume, $candles)),
        );
    }

    /** @return array{price: float, size: int, time: string, ageSeconds: int, stale: bool, source: string, transport: string, exchangeCode: string} */
    private function formatTrade(float $price, int $size, DateTimeImmutable $time, string $exchangeCode, \Illuminate\Support\Carbon $now, string $transport): array
    {
        $ageSeconds = max(0, $now->timestamp - (int) $time->format('U'));

        return [
            'price' => $price,
            'size' => $size,
            'time' => $time->format(DATE_ATOM),
            'ageSeconds' => $ageSeconds,
            'stale' => $ageSeconds > 30,
            'source' => 'IEX',
            'transport' => $transport,
            'exchangeCode' => $exchangeCode,
        ];
    }
}
