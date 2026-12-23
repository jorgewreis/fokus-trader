<?php

namespace App\Services\MarketData;

use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class AlpacaMarketCalendarClient
{
    /** @return array<string, array{open: string, close: string}> */
    public function sessions(DateTimeImmutable $from, DateTimeImmutable $to): array
    {
        $payload = $this->request()->get('/calendar', [
            'start' => $from->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d'),
            'end' => $to->setTimezone(new DateTimeZone('America/New_York'))->format('Y-m-d'),
        ])->throw()->json();

        if (! is_array($payload)) {
            throw new RuntimeException('Alpaca returned an invalid market calendar.');
        }

        $sessions = [];
        foreach ($payload as $session) {
            if (! is_array($session) || ! is_string($session['date'] ?? null)
                || ! is_string($session['open'] ?? null) || ! is_string($session['close'] ?? null)) {
                continue;
            }

            try {
                $timezone = new DateTimeZone('America/New_York');
                $open = new DateTimeImmutable($session['date'].' '.$session['open'], $timezone);
                $close = new DateTimeImmutable($session['date'].' '.$session['close'], $timezone);
            } catch (\Exception) {
                continue;
            }
            if ($open >= $close) {
                continue;
            }

            $sessions[$session['date']] = ['open' => $open->format(DATE_ATOM), 'close' => $close->format(DATE_ATOM)];
        }

        return $sessions;
    }

    private function request(): \Illuminate\Http\Client\PendingRequest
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
