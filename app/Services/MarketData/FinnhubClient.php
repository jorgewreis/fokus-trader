<?php

namespace App\Services\MarketData;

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
