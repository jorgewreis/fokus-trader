<?php

namespace App\Services\MarketData;

use DateTimeImmutable;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class AlpacaMarketClockClient
{
    /**
     * @return array{isOpen: bool, timestamp: DateTimeImmutable, nextOpen: DateTimeImmutable, nextClose: DateTimeImmutable}
     */
    public function clock(): array
    {
        $payload = $this->request()->get('/clock')->throw()->json();
        if (! is_array($payload)
            || ! is_bool($payload['is_open'] ?? null)
            || ! is_string($payload['timestamp'] ?? null)
            || ! is_string($payload['next_open'] ?? null)
            || ! is_string($payload['next_close'] ?? null)) {
            throw new RuntimeException('Alpaca returned an invalid market clock response.');
        }

        return [
            'isOpen' => $payload['is_open'],
            'timestamp' => new DateTimeImmutable($payload['timestamp']),
            'nextOpen' => new DateTimeImmutable($payload['next_open']),
            'nextClose' => new DateTimeImmutable($payload['next_close']),
        ];
    }

    private function request(): PendingRequest
    {
        $keyId = config('services.alpaca.api_key_id');
        $secretKey = config('services.alpaca.api_secret_key');

        if (! is_string($keyId) || trim($keyId) === '' || ! is_string($secretKey) || trim($secretKey) === '') {
            throw new RuntimeException('Alpaca is not configured.');
        }

        return Http::acceptJson()
            ->baseUrl(rtrim((string) config('services.alpaca.trading_base_url'), '/'))
            ->withHeaders([
                'APCA-API-KEY-ID' => $keyId,
                'APCA-API-SECRET-KEY' => $secretKey,
            ])
            ->connectTimeout(3)
            ->timeout((int) config('services.alpaca.timeout', 8));
    }
}
