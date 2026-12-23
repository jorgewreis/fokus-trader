<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\MarketDataController;

Route::get('/', function () {
    return view('trader.dashboard');
});

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
})->name('health');

Route::prefix('/api/market/iex')->middleware('throttle:12,1')->group(function () {
    Route::get('/trades', [MarketDataController::class, 'latestTrades'])->name('market.iex.trades');
    Route::get('/bars', [MarketDataController::class, 'minuteBars'])->name('market.iex.bars');
});
