<?php

namespace App\Services\MarketData;

use App\MarketData\Candle;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class AlpacaMarketDataClient
{
    /**
     * Get the latest IEX trades for a batch of symbols.
     *
     * @param  list<string>  $symbols
     * @return array<string, array{price: float, size: int, time: DateTimeImmutable, source: string, exchangeCode: string}>
     */
    public function latestTrades(array $symbols): array
    {
        $symbols = $this->normalizeSymbols($symbols);
        $payload = $this->get('/stocks/trades/latest', [
            'symbols' => implode(',', $symbols),
            'feed' => 'iex',
        ]);

        $trades = $payload['trades'] ?? null;
        if (! is_array($trades)) {
            throw new RuntimeException('Alpaca returned an invalid latest-trades response.');
        }

        $latest = [];
        foreach ($trades as $symbol => $trade) {
            if (! is_array($trade) || ! isset($trade['p'], $trade['s'], $trade['t']) || ! is_numeric($trade['p']) || ! is_numeric($trade['s'])) {
                continue;
            }

            $latest[$symbol] = [
                'price' => (float) $trade['p'],
                'size' => (int) $trade['s'],
                'time' => new DateTimeImmutable((string) $trade['t']),
                'source' => 'IEX',
                'exchangeCode' => (string) ($trade['x'] ?? ''),
            ];
        }

        return $latest;
    }

    /**
     * Fetch IEX one-minute bars with all response pages.
     *
     * @param  list<string>  $symbols
     * @return array<string, list<Candle>>
     */
    public function minuteBars(array $symbols, DateTimeImmutable $from, DateTimeImmutable $to): array
    {
        $symbols = $this->normalizeSymbols($symbols);
        if ($from >= $to) {
            throw new RuntimeException('A valid Alpaca bar time range is required.');
        }

        $barsBySymbol = array_fill_keys($symbols, []);
        $pageToken = null;

        do {
            $query = [
                'symbols' => implode(',', $symbols),
                'timeframe' => '1Min',
                'start' => $from->setTimezone(new DateTimeZone('UTC'))->format(DATE_ATOM),
                'end' => $to->setTimezone(new DateTimeZone('UTC'))->format(DATE_ATOM),
                'feed' => 'iex',
                'limit' => '10000',
                'sort' => 'asc',
            ];
            if ($pageToken !== null) {
                $query['page_token'] = $pageToken;
            }

            $payload = $this->get('/stocks/bars', $query);
            $bars = $payload['bars'] ?? null;
            if (! is_array($bars)) {
                throw new RuntimeException('Alpaca returned an invalid historical-bars response.');
            }

            foreach ($bars as $symbol => $series) {
                if (! isset($barsBySymbol[$symbol]) || ! is_array($series)) {
                    continue;
                }

                foreach ($series as $bar) {
                    if (! is_array($bar) || ! $this->hasValidBarValues($bar)) {
                        continue;
                    }

                    $barsBySymbol[$symbol][] = new Candle(
                        openTime: new DateTimeImmutable((string) $bar['t']),
                        open: (float) $bar['o'],
                        high: (float) $bar['h'],
                        low: (float) $bar['l'],
                        close: (float) $bar['c'],
                        volume: (float) $bar['v'],
                    );
                }
            }

            $pageToken = isset($payload['next_page_token']) && is_string($payload['next_page_token'])
                ? $payload['next_page_token']
                : null;
        } while ($pageToken !== null && $pageToken !== '');

        foreach ($barsBySymbol as &$series) {
            usort($series, static fn (Candle $left, Candle $right): int => $left->openTime <=> $right->openTime);
        }
        unset($series);

        return $barsBySymbol;
    }

    /** @param array<string, string> $query
     *  @return array<mixed>
     */
    private function get(string $endpoint, array $query): array
    {
        $response = $this->request()->get($endpoint, $query)->throw();
        $payload = $response->json();

        if (! is_array($payload)) {
            throw new RuntimeException('Alpaca returned an invalid JSON response.');
        }

        return $payload;
    }

    private function request(): PendingRequest
    {
        $keyId = config('services.alpaca.api_key_id');
        $secretKey = config('services.alpaca.api_secret_key');

        if (! is_string($keyId) || trim($keyId) === '' || ! is_string($secretKey) || trim($secretKey) === '') {
            throw new RuntimeException('Alpaca is not configured. Set APCA_API_KEY_ID and APCA_API_SECRET_KEY on the server.');
        }

        return Http::acceptJson()
            ->baseUrl(rtrim((string) config('services.alpaca.data_base_url'), '/'))
            ->withHeaders([
                'APCA-API-KEY-ID' => $keyId,
                'APCA-API-SECRET-KEY' => $secretKey,
            ])
            ->connectTimeout(3)
            ->timeout((int) config('services.alpaca.timeout', 8));
    }

    /** @param list<string> $symbols
     *  @return list<string>
     */
    private function normalizeSymbols(array $symbols): array
    {
        $normalized = array_values(array_unique(array_map(static fn (string $symbol): string => strtoupper(trim($symbol)), $symbols)));

        if ($normalized === [] || count($normalized) > 30 || in_array('', $normalized, true)) {
            throw new RuntimeException('Alpaca IEX requests require between 1 and 30 valid symbols.');
        }

        return $normalized;
    }

    /** @param array<string, mixed> $bar */
    private function hasValidBarValues(array $bar): bool
    {
        foreach (['t', 'o', 'h', 'l', 'c', 'v'] as $field) {
            if (! array_key_exists($field, $bar) || ($field !== 't' && ! is_numeric($bar[$field]))) {
                return false;
            }
        }

        return is_string($bar['t']);
    }
}
