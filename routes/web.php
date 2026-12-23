<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('trader.dashboard');
});

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
})->name('health');
