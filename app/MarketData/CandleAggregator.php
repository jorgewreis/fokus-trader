<?php

namespace App\MarketData;

use DateTimeImmutable;
use InvalidArgumentException;

final class CandleAggregator
{
    /**
     * Aggregate complete one-minute candles into supported intervals.
     * Groups align to the supplied exchange session open, so a 09:30 ET
     * session produces boundaries at 09:30, 09:35, 09:40, and so on.
     * Incomplete groups are omitted to keep market data gaps visible.
     *
     * @param  list<Candle>  $minuteCandles
     * @return list<Candle>
     */
    public function aggregate(array $minuteCandles, DateTimeImmutable $sessionOpen, int $intervalMinutes): array
    {
        if (! in_array($intervalMinutes, [1, 2, 5, 15], true)) {
            throw new InvalidArgumentException('Supported candle intervals are 1, 2, 5, and 15 minutes.');
        }

        if ($intervalMinutes === 1) {
            return $this->orderedMinuteCandles($minuteCandles);
        }

        $orderedCandles = $this->orderedMinuteCandles($minuteCandles);
        $groups = [];
        $invalidGroups = [];
        $sessionOpenTimestamp = (int) $sessionOpen->format('U');

        foreach ($orderedCandles as $candle) {
            $secondsFromOpen = (int) $candle->openTime->format('U') - $sessionOpenTimestamp;

            if ($secondsFromOpen < 0 || $secondsFromOpen % 60 !== 0) {
                continue;
            }

            $minuteOffset = intdiv($secondsFromOpen, 60);
            $groupStartOffset = intdiv($minuteOffset, $intervalMinutes) * $intervalMinutes;

            if (isset($groups[$groupStartOffset][$minuteOffset])) {
                $invalidGroups[$groupStartOffset] = true;
                continue;
            }

            $groups[$groupStartOffset][$minuteOffset] = $candle;
        }

        $aggregated = [];

        foreach ($groups as $groupStartOffset => $group) {
            if (isset($invalidGroups[$groupStartOffset]) || count($group) !== $intervalMinutes) {
                continue;
            }

            $first = $group[$groupStartOffset] ?? null;
            $last = $group[$groupStartOffset + $intervalMinutes - 1] ?? null;

            if ($first === null || $last === null) {
                continue;
            }

            $candles = [];
            for ($offset = $groupStartOffset; $offset < $groupStartOffset + $intervalMinutes; $offset++) {
                if (! isset($group[$offset])) {
                    continue 2;
                }
                $candles[] = $group[$offset];
            }

            $aggregated[] = new Candle(
                openTime: $first->openTime,
                open: $first->open,
                high: max(array_map(static fn (Candle $candle): float => $candle->high, $candles)),
                low: min(array_map(static fn (Candle $candle): float => $candle->low, $candles)),
                close: $last->close,
                volume: array_sum(array_map(static fn (Candle $candle): float => $candle->volume, $candles)),
            );
        }

        return $aggregated;
    }

    /**
     * @param  list<Candle>  $candles
     * @return list<Candle>
     */
    private function orderedMinuteCandles(array $candles): array
    {
        usort($candles, static fn (Candle $left, Candle $right): int => $left->openTime <=> $right->openTime);

        return $candles;
    }
}
