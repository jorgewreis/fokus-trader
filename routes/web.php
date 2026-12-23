<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\MarketDataController;
use App\Http\Controllers\MarketCatalogController;
use App\Http\Controllers\MarketSessionController;
use App\Http\Controllers\FxReferenceRateController;
use App\Http\Controllers\TraderStateController;
use App\Http\Controllers\ClientErrorLogController;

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

Route::get('/api/trader/state', [TraderStateController::class, 'show'])->middleware('throttle:30,1')->name('trader.state.show');
Route::put('/api/trader/state', [TraderStateController::class, 'update'])->middleware('throttle:30,1')->name('trader.state.update');
Route::get('/api/trader/client-errors', [ClientErrorLogController::class, 'index'])->middleware('throttle:20,1')->name('trader.client-errors.index');
Route::post('/api/trader/client-errors', [ClientErrorLogController::class, 'store'])->middleware('throttle:20,1')->name('trader.client-errors.store');
Route::delete('/api/trader/client-errors', [ClientErrorLogController::class, 'destroy'])->middleware('throttle:5,1')->name('trader.client-errors.destroy');
