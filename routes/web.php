<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\MarketDataController;
use App\Http\Controllers\MarketCatalogController;
use App\Http\Controllers\MarketSessionController;
use App\Http\Controllers\FxReferenceRateController;

Route::get('/', function () {
    return view('trader.dashboard');
});

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
})->name('health');

Route::prefix('/api/market/iex')->middleware('throttle:20,1')->group(function () {
    Route::get('/trades', [MarketDataController::class, 'latestTrades'])->name('market.iex.trades');
    Route::get('/bars', [MarketDataController::class, 'minuteBars'])->name('market.iex.bars');
});

Route::get('/api/market/sessions', [MarketSessionController::class, 'status'])
    ->middleware('throttle:20,1')
    ->name('market.sessions');

Route::get('/api/market/catalog', [MarketCatalogController::class, 'index'])
    ->middleware('throttle:20,1')
    ->name('market.catalog');

Route::get('/api/market/fx/usd-brl', [FxReferenceRateController::class, 'show'])
    ->middleware('throttle:20,1')
    ->name('market.fx.usd-brl');
