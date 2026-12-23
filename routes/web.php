<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Auth\AuthenticationController;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\Request;
use App\Http\Controllers\MarketDataController;
use App\Http\Controllers\MarketCatalogController;
use App\Http\Controllers\MarketSessionController;
use App\Http\Controllers\FxReferenceRateController;
use App\Http\Controllers\TraderStateController;
use App\Http\Controllers\ClientErrorLogController;

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthenticationController::class, 'loginForm'])->name('login');
    Route::post('/login', [AuthenticationController::class, 'login'])->middleware('throttle:30,15')->name('login.store');
    Route::get('/register', [AuthenticationController::class, 'registerForm'])->name('register');
    Route::post('/register', [AuthenticationController::class, 'register'])->middleware('throttle:5,60')->name('register.store');
    Route::get('/forgot-password', [AuthenticationController::class, 'forgotForm'])->name('password.request');
    Route::post('/forgot-password', [AuthenticationController::class, 'sendResetLink'])->middleware('throttle:5,15')->name('password.email');
    Route::get('/reset-password/{token}', [AuthenticationController::class, 'resetForm'])->name('password.reset');
    Route::post('/reset-password', [AuthenticationController::class, 'resetPassword'])->middleware('throttle:5,15')->name('password.update');
});

Route::get('/email/verify', function () { return view('auth.verify-email'); })->middleware('auth')->name('verification.notice');
Route::get('/email/verify/{id}/{hash}', function (EmailVerificationRequest $request) {
    $request->fulfill();
    return redirect('/login')->with('status', 'E-mail confirmado. Agora você pode entrar.');
})->middleware(['auth', 'signed', 'throttle:6,1'])->name('verification.verify');
Route::post('/email/verification-notification', function (Request $request) {
    $request->user()->sendEmailVerificationNotification();
    return back()->with('status', 'Enviamos um novo link de confirmação.');
})->middleware(['auth', 'throttle:6,1'])->name('verification.send');
Route::post('/logout', [AuthenticationController::class, 'logout'])->middleware('auth')->name('logout');
Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/account/sessions', [AuthenticationController::class, 'sessions'])->name('account.sessions');
    Route::delete('/account/sessions/{sessionId}', [AuthenticationController::class, 'revokeSession'])->name('account.sessions.revoke');
});
Route::get('/', function () { return view('trader.dashboard'); })->middleware(['auth', 'verified'])->name('dashboard');

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
})->name('health');

Route::prefix('/api/market/iex')->middleware(['auth', 'verified', 'throttle:20,1'])->group(function () {
    Route::get('/trades', [MarketDataController::class, 'latestTrades'])->name('market.iex.trades');
    Route::get('/bars', [MarketDataController::class, 'minuteBars'])->name('market.iex.bars');
});

Route::get('/api/market/sessions', [MarketSessionController::class, 'status'])
    ->middleware(['auth', 'verified', 'throttle:20,1'])
    ->name('market.sessions');

Route::get('/api/market/catalog', [MarketCatalogController::class, 'index'])
    ->middleware(['auth', 'verified', 'throttle:20,1'])
    ->name('market.catalog');

Route::get('/api/market/fx/usd-brl', [FxReferenceRateController::class, 'show'])
    ->middleware(['auth', 'verified', 'throttle:20,1'])
    ->name('market.fx.usd-brl');

Route::get('/api/trader/state', [TraderStateController::class, 'show'])->middleware(['auth', 'verified', 'throttle:30,1'])->name('trader.state.show');
Route::put('/api/trader/state', [TraderStateController::class, 'update'])->middleware(['auth', 'verified', 'throttle:30,1'])->name('trader.state.update');
Route::get('/api/trader/client-errors', [ClientErrorLogController::class, 'index'])->middleware(['auth', 'verified', 'throttle:20,1'])->name('trader.client-errors.index');
Route::post('/api/trader/client-errors', [ClientErrorLogController::class, 'store'])->middleware(['auth', 'verified', 'throttle:20,1'])->name('trader.client-errors.store');
Route::delete('/api/trader/client-errors', [ClientErrorLogController::class, 'destroy'])->middleware(['auth', 'verified', 'throttle:5,1'])->name('trader.client-errors.destroy');
