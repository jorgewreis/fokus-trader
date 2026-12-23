<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ClientErrorLogController extends Controller
{
    public function index(): JsonResponse
    {
        $cutoff = now('UTC')->subDays(30)->getTimestamp();
        $entries = array_values(array_filter($this->read(), static fn (array $entry): bool => ($entry['timestamp'] ?? 0) >= $cutoff));
        $this->write($entries);

        return response()->json(['errors' => array_slice($entries, -200)])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        if (! $this->sameOrigin($request)) {
            return response()->json(['error' => 'Origin not allowed.'], 403);
        }
        $code = $request->input('code');
        $component = $request->input('component');
        if (! is_string($code) || preg_match('/^[a-z0-9._-]{1,80}$/i', $code) !== 1
            || ! is_string($component) || preg_match('/^[a-z0-9._-]{1,40}$/i', $component) !== 1) {
            return response()->json(['error' => 'Provide a technical code and component.'], 422);
        }

        $entries = array_values(array_filter($this->read(), static fn (array $entry): bool => ($entry['timestamp'] ?? 0) >= now('UTC')->subDays(30)->getTimestamp()));
        $entries[] = ['id' => bin2hex(random_bytes(8)), 'timestamp' => now('UTC')->getTimestamp(), 'code' => $code, 'component' => $component];
        $this->write(array_slice($entries, -1000));

        return response()->json(['logged' => true], 201);
    }

    public function destroy(Request $request): JsonResponse
    {
        if (! $this->sameOrigin($request)) {
            return response()->json(['error' => 'Origin not allowed.'], 403);
        }
        $this->write([]);

        return response()->json(['cleared' => true]);
    }

    /** @return list<array<string, mixed>> */
    private function read(): array
    {
        $path = storage_path('app/private/client-error-log.json');
        $entries = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];

        return is_array($entries) ? array_values(array_filter($entries, 'is_array')) : [];
    }

    /** @param list<array<string, mixed>> $entries */
    private function write(array $entries): void
    {
        $directory = storage_path('app/private');
        if (! is_dir($directory)) mkdir($directory, 0700, true);
        $path = $directory.'/client-error-log.json';
        $temporary = $path.'.'.bin2hex(random_bytes(6)).'.tmp';
        if (file_put_contents($temporary, json_encode($entries, JSON_THROW_ON_ERROR), LOCK_EX) === false || ! rename($temporary, $path)) {
            @unlink($temporary);
            throw new \RuntimeException('Could not persist client error log.');
        }
        @chmod($path, 0600);
    }

    private function sameOrigin(Request $request): bool
    {
        $origin = $request->header('Origin');

        return $origin === null || parse_url($origin, PHP_URL_HOST) === $request->getHost();
    }
}
