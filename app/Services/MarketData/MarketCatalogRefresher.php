<?php

namespace App\Services\MarketData;

use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class MarketCatalogRefresher
{
    private const BATCH_SIZE = 100;

    private const MINIMUM_COVERAGE_RATIO = 0.8;

    /**
     * Refresh eligible IEX instruments, ranked by average daily volume.
     *
     * @return array<string, mixed>
     */
    public function refresh(): array
    {
        $assets = $this->activeUsEquities();
        $eligible = array_values(array_filter($assets, fn (array $asset): bool => $this->isEligible($asset)));
        $dailyBars = [];
        $windowStart = now('America/New_York')->subDays(30)->startOfDay();
        $calendar = $this->completedSessions($windowStart->toDateString(), now('America/New_York')->toDateString());
        $completedSessionDates = $calendar['dates'];
        $lastCompletedSession = end($completedSessionDates);
        if (! is_string($lastCompletedSession)) {
            throw new RuntimeException('Alpaca did not provide a completed regular session.');
        }
        $minimumCoverage = (int) ceil(count($completedSessionDates) * self::MINIMUM_COVERAGE_RATIO);

        foreach (array_chunk($eligible, self::BATCH_SIZE) as $batch) {
            foreach ($this->fetchDailyBars(array_column($batch, 'symbol'), $windowStart->copy()->utc()->toIso8601String(), $calendar['timestamp']) as $symbol => $bars) {
                $dailyBars[$symbol] = $bars;
            }
        }

        $byExchange = ['NYSE' => [], 'NASDAQ' => []];

        foreach ($eligible as $asset) {
            $bars = $dailyBars[$asset['symbol']] ?? [];
            $completedBars = array_values(array_filter($bars, static function (array $bar) use ($completedSessionDates): bool {
                try {
                    $time = new DateTimeImmutable($bar['t']);
                } catch (\Exception) {
                    return false;
                }

                return in_array($time->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d'), $completedSessionDates, true);
            }));

            if (count($completedBars) < $minimumCoverage) {
                continue;
            }

            $lastBar = end($completedBars);
            if (! is_array($lastBar) || ! isset($lastBar['t'], $lastBar['v']) || ! is_numeric($lastBar['v'])) {
                continue;
            }
            try {
                $lastBarTime = new DateTimeImmutable($lastBar['t']);
            } catch (\Exception) {
                continue;
            }
            if ($lastBarTime->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d') !== $lastCompletedSession) {
                continue;
            }

            $volumes = array_values(array_filter(array_map(
                static fn (array $bar): ?float => isset($bar['v']) && is_numeric($bar['v']) && (float) $bar['v'] >= 0 ? (float) $bar['v'] : null,
                $completedBars,
            ), static fn (?float $volume): bool => $volume !== null));
            if ($volumes === []) {
                continue;
            }

            $byExchange[$asset['exchange']][] = [
                'symbol' => $asset['symbol'],
                'name' => $asset['name'],
                'exchange' => $asset['exchange'],
                'averageDailyVolume' => array_sum($volumes) / count($volumes),
                'volumeSessions' => count($volumes),
                'lastClose' => isset($lastBar['c']) && is_numeric($lastBar['c']) ? (float) $lastBar['c'] : null,
                'changePercent' => $this->changePercent($completedBars),
                'lastBarAt' => $lastBarTime->format(DATE_ATOM),
            ];
        }

        foreach ($byExchange as &$instruments) {
            usort($instruments, static fn (array $left, array $right): int => $right['averageDailyVolume'] <=> $left['averageDailyVolume']);
        }
        unset($instruments);

        return [
            'status' => 'available',
            'source' => 'Alpaca IEX',
            'windowStart' => $windowStart->copy()->utc()->toIso8601String(),
            'refreshedAt' => now('UTC')->toIso8601String(),
            'completedSessions' => count($completedSessionDates),
            'minimumCoverageSessions' => $minimumCoverage,
            'providerSymbols' => array_values(array_unique(array_column($assets, 'symbol'))),
            'exchanges' => $byExchange,
        ];
    }

    /** @param list<array<string, mixed>> $bars */
    private function changePercent(array $bars): ?float
    {
        if (count($bars) < 2) {
            return null;
        }

        $last = $bars[count($bars) - 1]['c'] ?? null;
        $previous = $bars[count($bars) - 2]['c'] ?? null;
        if (! is_numeric($last) || ! is_numeric($previous) || (float) $previous === 0.0) {
            return null;
        }

        return (((float) $last - (float) $previous) / (float) $previous) * 100;
    }

    /** @return list<array{symbol: string, name: string, exchange: string}> */
    private function activeUsEquities(): array
    {
        $payload = $this->tradingRequest()->get('/assets', [
            'status' => 'active',
            'asset_class' => 'us_equity',
        ])->throw()->json();

        if (! is_array($payload)) {
            throw new RuntimeException('Alpaca returned an invalid asset catalog.');
        }

        $assets = [];
        foreach ($payload as $asset) {
            if (! is_array($asset)) {
                continue;
            }
            $symbol = strtoupper(trim((string) ($asset['symbol'] ?? '')));
            $name = trim((string) ($asset['name'] ?? ''));
            $exchange = strtoupper(trim((string) ($asset['exchange'] ?? '')));
            if ($symbol !== '' && $name !== '' && in_array($exchange, ['NYSE', 'NASDAQ'], true)) {
                $assets[] = ['symbol' => $symbol, 'name' => $name, 'exchange' => $exchange];
            }
        }

        return $assets;
    }

    /** @param list<string> $symbols
     *  @return array<string, list<array{t: string, v: float|int}>>
     */
    private function fetchDailyBars(array $symbols, string $from, string $to): array
    {
        $results = [];
        $pageToken = null;

        do {
            $query = [
                'symbols' => implode(',', $symbols),
                'timeframe' => '1Day',
                'start' => $from,
                'end' => $to,
                'feed' => 'iex',
                'limit' => '10000',
                'sort' => 'asc',
            ];
            if ($pageToken !== null) {
                $query['page_token'] = $pageToken;
            }

            $payload = $this->dataRequest()->get('/stocks/bars', $query)->throw()->json();
            if (! is_array($payload) || ! is_array($payload['bars'] ?? null)) {
                throw new RuntimeException('Alpaca returned an invalid daily-bars response.');
            }
            foreach ($payload['bars'] as $symbol => $bars) {
                if (is_array($bars)) {
                    $results[$symbol] = array_merge($results[$symbol] ?? [], $bars);
                }
            }
            $pageToken = is_string($payload['next_page_token'] ?? null) && $payload['next_page_token'] !== ''
                ? $payload['next_page_token']
                : null;
        } while ($pageToken !== null);

        return $results;
    }

    /** @return array{dates: list<string>, timestamp: string} */
    private function completedSessions(string $from, string $to): array
    {
        $clock = $this->tradingRequest()->get('/clock')->throw()->json();
        if (! is_array($clock) || ! is_string($clock['timestamp'] ?? null)) {
            throw new RuntimeException('Alpaca returned an invalid market clock.');
        }
        $timestamp = new DateTimeImmutable($clock['timestamp']);
        $calendar = $this->tradingRequest()->get('/calendar', ['start' => $from, 'end' => $to])->throw()->json();
        if (! is_array($calendar)) {
            throw new RuntimeException('Alpaca returned an invalid market calendar.');
        }

        $dates = [];
        foreach ($calendar as $session) {
            if (! is_array($session) || ! is_string($session['date'] ?? null) || ! is_string($session['close'] ?? null)) {
                continue;
            }
            $close = new DateTimeImmutable($session['date'].' '.$session['close'], new DateTimeZone('America/New_York'));
            if ($close <= $timestamp) {
                $dates[] = $session['date'];
            }
        }
        sort($dates);

        return ['dates' => $dates, 'timestamp' => $timestamp->format(DATE_ATOM)];
    }

    /** @param array{symbol: string, name: string, exchange: string} $asset */
    private function isEligible(array $asset): bool
    {
        $name = trim($asset['name']);
        $commonOrAdr = preg_match('/\b(common\s+(?:stock|shares?))\b|\b(ordinary\s+(?:stock|shares?))\b|\b(american\s+(?:depositary|depository)\s+(?:shares?|shs|ads)|adr)\b/i', $name) === 1
            || preg_match('/\b(?:inc(?:orporated)?|corp(?:oration)?|company|co|ltd|limited|plc|s\.?a\.?|n\.?v\.?|a\.?g\.?|bancorporation)\.?$/i', $name) === 1;
        $excluded = preg_match('/\b(preferred|preference|etf|exchange[ -]traded fund|fund|trust|warrants?|rights?|units?|debt|notes?|debentures?|bonds?)\b/i', $name) === 1;

        return $commonOrAdr && ! $excluded && preg_match('/^[A-Z0-9][A-Z0-9.\-]{0,14}$/', $asset['symbol']) === 1;
    }

    private function tradingRequest(): \Illuminate\Http\Client\PendingRequest
    {
        return $this->authenticatedRequest((string) config('services.alpaca.trading_base_url'));
    }

    private function dataRequest(): \Illuminate\Http\Client\PendingRequest
    {
        return $this->authenticatedRequest((string) config('services.alpaca.data_base_url'));
    }

    private function authenticatedRequest(string $baseUrl): \Illuminate\Http\Client\PendingRequest
    {
        $keyId = config('services.alpaca.api_key_id');
        $secretKey = config('services.alpaca.api_secret_key');
        if (! is_string($keyId) || trim($keyId) === '' || ! is_string($secretKey) || trim($secretKey) === '') {
            throw new RuntimeException('Alpaca is not configured.');
        }

        return Http::acceptJson()
            ->baseUrl(rtrim($baseUrl, '/'))
            ->withHeaders([
                'APCA-API-KEY-ID' => $keyId,
                'APCA-API-SECRET-KEY' => $secretKey,
            ])
            ->connectTimeout(3)
            ->timeout((int) config('services.alpaca.timeout', 8));
    }
}
