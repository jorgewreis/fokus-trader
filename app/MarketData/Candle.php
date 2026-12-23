<?php

namespace App\MarketData;

use DateTimeImmutable;
use InvalidArgumentException;

final readonly class Candle
{
    public function __construct(
        public DateTimeImmutable $openTime,
        public float $open,
        public float $high,
        public float $low,
        public float $close,
        public float $volume,
    ) {
        if (! is_finite($open) || ! is_finite($high) || ! is_finite($low) || ! is_finite($close) || ! is_finite($volume)) {
            throw new InvalidArgumentException('Candle values must be finite numbers.');
        }

        if ($low > min($open, $close) || $high < max($open, $close) || $high < $low) {
            throw new InvalidArgumentException('Candle OHLC values are inconsistent.');
        }

        if ($volume < 0) {
            throw new InvalidArgumentException('Candle volume cannot be negative.');
        }
    }
}
