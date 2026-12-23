<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

final class TraderStateController extends Controller
{
    public function show(): JsonResponse
    {
        $state = $this->withStateLock(fn (): array => $this->readState());

        return response()->json($state)->header('Cache-Control', 'no-store');
    }

    public function update(Request $request): JsonResponse
    {
        if (! $this->sameOrigin($request)) {
            return response()->json(['error' => 'Origin not allowed.'], 403);
        }

        $values = $request->input('values');
        if (! is_array($values) || strlen((string) json_encode($values)) > 1_000_000) {
            return response()->json(['error' => 'State must be a JSON object no larger than 1 MB.'], 422);
        }
        foreach ($values as $key => $value) {
            if (! is_string($key) || ! str_starts_with($key, 'fokus-trader-') || ! is_string($value)) {
                return response()->json(['error' => 'State keys and values are invalid.'], 422);
            }
        }

        $expectedUpdatedAt = $request->input('updatedAt');
        if ($expectedUpdatedAt !== null && ! is_string($expectedUpdatedAt)) {
            return response()->json(['error' => 'State version is invalid.'], 422);
        }
        $directory = storage_path('app/private');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
            throw new RuntimeException('Could not create private state directory.');
        }

        return $this->withStateLock(function () use ($directory, $expectedUpdatedAt, $values): JsonResponse {
            $current = $this->readState();
            if ($expectedUpdatedAt !== $current['updatedAt']) {
                return response()->json([
                    'error' => 'State changed in another session.',
                    'updatedAt' => $current['updatedAt'],
                ], 409)->header('Cache-Control', 'no-store');
            }

            $result = ['values' => $values, 'updatedAt' => now('UTC')->format('Y-m-d\\TH:i:s.u\\Z')];
            $path = $directory.'/trader-state.json';
            $temporaryPath = $path.'.'.bin2hex(random_bytes(6)).'.tmp';
            if (file_put_contents($temporaryPath, json_encode($result, JSON_THROW_ON_ERROR), LOCK_EX) === false
                || ! rename($temporaryPath, $path)) {
                @unlink($temporaryPath);
                throw new RuntimeException('Could not persist trader state.');
            }
            @chmod($path, 0600);

            return response()->json(['saved' => true, 'updatedAt' => $result['updatedAt']])
                ->header('Cache-Control', 'no-store');
        });
    }

    /** @return array{values: array<string, string>, updatedAt: string|null} */
    private function readState(): array
    {
        $path = storage_path('app/private/trader-state.json');
        if (! is_file($path)) {
            return ['values' => [], 'updatedAt' => null];
        }
        $decoded = json_decode((string) file_get_contents($path), true);

        return is_array($decoded) && is_array($decoded['values'] ?? null)
            ? ['values' => $decoded['values'], 'updatedAt' => $decoded['updatedAt'] ?? null]
            : ['values' => [], 'updatedAt' => null];
    }

    private function withStateLock(callable $callback): mixed
    {
        $directory = storage_path('app/private');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
            throw new RuntimeException('Could not create private state directory.');
        }

        $handle = fopen($directory.'/trader-state.lock', 'c');
        if ($handle === false) {
            throw new RuntimeException('Could not open private state lock.');
        }

        try {
            if (! flock($handle, LOCK_EX)) {
                throw new RuntimeException('Could not lock private trader state.');
            }

            return $callback();
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    private function sameOrigin(Request $request): bool
    {
        $origin = $request->header('Origin');

        return $origin === null || parse_url($origin, PHP_URL_HOST) === $request->getHost();
    }
}
