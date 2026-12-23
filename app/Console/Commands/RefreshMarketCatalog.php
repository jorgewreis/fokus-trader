<?php

namespace App\Console\Commands;

use App\Services\MarketData\MarketCatalogRefresher;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use RuntimeException;

final class RefreshMarketCatalog extends Command
{
    protected $signature = 'market:catalog:refresh';

    protected $description = 'Refresh the eligible NYSE and Nasdaq IEX asset catalog';

    public function handle(MarketCatalogRefresher $refresher): int
    {
        try {
            $catalog = $refresher->refresh();
            $path = storage_path('app/private/market-catalog.json');
            $directory = dirname($path);
            if (! is_dir($directory) && ! mkdir($directory, 0770, true) && ! is_dir($directory)) {
                throw new RuntimeException('Could not create the private market catalog directory.');
            }

            $temporaryPath = $path.'.'.getmypid().'.tmp';
            if (file_put_contents($temporaryPath, json_encode($catalog, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES), LOCK_EX) === false
                || ! rename($temporaryPath, $path)) {
                @unlink($temporaryPath);
                throw new RuntimeException('Could not save the private market catalog.');
            }
            @chmod($path, 0660);

            $counts = array_map('count', $catalog['exchanges']);
            $this->info(sprintf('IEX catalog saved: NYSE %d, Nasdaq %d.', $counts['NYSE'], $counts['NASDAQ']));

            return self::SUCCESS;
        } catch (\Throwable $exception) {
            Log::warning('Alpaca IEX market catalog refresh failed.', ['exception' => $exception::class]);
            $this->error('Catalog refresh failed; the last saved catalog was preserved.');

            return self::FAILURE;
        }
    }
}
