<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'finnhub' => [
        'base_url' => env('FINNHUB_BASE_URL', 'https://finnhub.io/api/v1'),
        'api_key' => env('FINNHUB_API_KEY'),
        'timeout' => (int) env('FINNHUB_TIMEOUT', 8),
    ],

    'alpaca' => [
        'data_base_url' => env('ALPACA_DATA_BASE_URL', 'https://data.alpaca.markets/v2'),
        'trading_base_url' => env('ALPACA_TRADING_BASE_URL', 'https://paper-api.alpaca.markets/v2'),
        'api_key_id' => env('APCA_API_KEY_ID'),
        'api_secret_key' => env('APCA_API_SECRET_KEY'),
        'feed' => env('ALPACA_DATA_FEED', 'iex'),
        'timeout' => (int) env('ALPACA_TIMEOUT', 8),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
