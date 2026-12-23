<?php

namespace App\Services\MarketData;

use App\MarketData\Candle;
use DateTimeImmutable;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class FinnhubClient
{
    /** @return array<string, mixed> */
    public function marketStatus(string $exchange = 'US'): array
    {
        return $this->get('/stock/market-status', ['exchange' => $exchange]);
    }

    /** @return array<string, mixed> */
    public function marketHolidays(string $exchange = 'US'): array
    {
        return $this->get('/stock/market-holiday', ['exchange' => $exchange]);
    }

    /**
     * @return list<array{currency: string, description: string, displaySymbol: string, mic: string, symbol: string, type: string}>
     */
    public function stockSymbols(string $mic): array
    {
        $symbols = $this->get('/stock/symbol', ['exchange' => 'US', 'mic' => $mic]);

        if (! array_is_list($symbols)) {
            throw new RuntimeException('Finnhub returned an invalid symbol catalog.');
        }

        return array_values(array_filter($symbols, static fn (mixed $symbol): bool => is_array($symbol)));
    }

    /**
     * Fetch one-minute historical candles. Finnhub timestamps are Unix seconds.
     * A `no_data` response is returned as an empty list so gaps remain visible.
     *
     * @return list<Candle>
     */
    public function minuteCandles(string $symbol, DateTimeImmutable $from, DateTimeImmutable $to): array
    {
        $fromTimestamp = (int) $from->format('U');
        $toTimestamp = (int) $to->format('U');

        if ($symbol === '' || $fromTimestamp >= $toTimestamp || ($toTimestamp - $fromTimestamp) > 30 * 86400) {
            throw new RuntimeException('Provide a symbol and a valid candle range of at most 30 days.');
        }

        $payload = $this->get('/stock/candle', [
            'symbol' => $symbol,
            'resolution' => '1',
            'from' => (string) $fromTimestamp,
            'to' => (string) $toTimestamp,
        ]);

        if (($payload['s'] ?? null) === 'no_data') {
            return [];
        }

        if (($payload['s'] ?? null) !== 'ok') {
            throw new RuntimeException('Finnhub did not return valid one-minute candle data.');
        }

        $fields = ['t', 'o', 'h', 'l', 'c', 'v'];
        foreach ($fields as $field) {
            if (! isset($payload[$field]) || ! is_array($payload[$field]) || ! array_is_list($payload[$field])) {
                throw new RuntimeException('Finnhub returned an incomplete candle series.');
            }
        }

        $count = count($payload['t']);
        foreach ($fields as $field) {
            if (count($payload[$field]) !== $count) {
                throw new RuntimeException('Finnhub returned candle series with mismatched lengths.');
            }
        }

        $candles = [];
        for ($index = 0; $index < $count; $index++) {
            foreach (['t', 'o', 'h', 'l', 'c', 'v'] as $field) {
                if (! is_numeric($payload[$field][$index])) {
                    throw new RuntimeException('Finnhub returned a non-numeric candle value.');
                }
            }

            $candles[] = new Candle(
                openTime: new DateTimeImmutable('@'.(int) $payload['t'][$index]),
                open: (float) $payload['o'][$index],
                high: (float) $payload['h'][$index],
                low: (float) $payload['l'][$index],
                close: (float) $payload['c'][$index],
                volume: (float) $payload['v'][$index],
            );
        }

        return $candles;
    }

    /** @param array<string, string> $query
     *  @return array<mixed>
     */
    private function get(string $endpoint, array $query): array
    {
        $apiKey = config('services.finnhub.api_key');

        if (! is_string($apiKey) || trim($apiKey) === '') {
            throw new RuntimeException('Finnhub is not configured. Set FINNHUB_API_KEY on the server.');
        }

        $response = $this->request()
            ->get($endpoint, [...$query, 'token' => $apiKey])
            ->throw();

        $payload = $response->json();

        if (! is_array($payload)) {
            throw new RuntimeException('Finnhub returned an invalid JSON response.');
        }

        return $payload;
    }

    private function request(): PendingRequest
    {
        return Http::acceptJson()
            ->baseUrl(rtrim((string) config('services.finnhub.base_url'), '/'))
            ->connectTimeout(3)
            ->timeout((int) config('services.finnhub.timeout', 8));
    }
}
