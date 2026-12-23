<?php

namespace App\Services\MarketData;

use DateTimeImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

final class UsdBrlReferenceRate
{
    public function current(): array
    {
        $freshKey = 'fx:usd-brl:latest';
        try {
            $quote = Cache::remember($freshKey, now()->addHours(3), function (): array {
                $payload = Http::connectTimeout(3)->timeout(6)->get('https://api.frankfurter.dev/v1/latest', [
                    'base' => 'USD', 'symbols' => 'BRL',
                ])->throw()->json();
                if (! is_numeric($payload['rates']['BRL'] ?? null) || ! is_string($payload['date'] ?? null)) {
                    throw new \UnexpectedValueException('Frankfurter returned an invalid USD/BRL quote.');
                }

                $quote = ['rate' => (float) $payload['rates']['BRL'], 'effectiveDate' => $payload['date'], 'source' => 'Frankfurter / BCE', 'fetchedAt' => now('UTC')->toIso8601String()];
                Cache::put('fx:usd-brl:last-known', $quote, now()->addDays(7));

                return $quote;
            });
        } catch (Throwable) {
            $quote = Cache::get('fx:usd-brl:last-known');
            if (! is_array($quote)) {
                return ['available' => false, 'stale' => true, 'source' => 'Frankfurter / BCE'];
            }
        }

        try {
            $effective = new DateTimeImmutable($quote['effectiveDate']);
            $stale = $effective->getTimestamp() < now('UTC')->subHours(96)->getTimestamp();
        } catch (Throwable) {
            $stale = true;
        }

        return [...$quote, 'available' => ! $stale, 'stale' => $stale, 'maximumAgeHours' => 96];
    }
}
