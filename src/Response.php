<?php

declare(strict_types=1);

namespace SqliLab;

final class Response
{
    /**
     * @param array<string, mixed> $response
     * @return array<string, mixed>
     */
    public static function withStatuses(
        array $response,
        int $status,
        ?bool $outcomeSuccess = null,
        ?string $outcomeCode = null
    ): array {
        if (!array_key_exists('success', $response) || !array_key_exists('scenario', $response)) {
            return $response;
        }

        $sqlSuccess = (bool) $response['success'];
        $transportSuccess = $status >= 200 && $status < 400;
        $businessSuccess = $outcomeSuccess ?? ($transportSuccess && $sqlSuccess);

        $response['transport'] = [
            'success' => $transportSuccess,
            'status' => $status,
        ];

        if (is_array($response['execution'] ?? null)) {
            $response['execution']['success'] = $sqlSuccess;
        }

        $response['outcome'] = [
            'success' => $businessSuccess,
            'code' => $outcomeCode ?? self::defaultOutcomeCode($response, $status, $businessSuccess),
        ];

        return $response;
    }

    /** @param array<string, mixed> $response */
    private static function defaultOutcomeCode(array $response, int $status, bool $success): string
    {
        if ($success) {
            return 'SUCCESS';
        }

        $errorCode = $response['error']['code'] ?? null;

        if (is_string($errorCode) && $errorCode !== '') {
            return $errorCode;
        }

        return match ($status) {
            401 => 'UNAUTHENTICATED',
            403 => 'FORBIDDEN',
            404 => 'NOT_FOUND',
            409 => 'CONFLICT',
            default => 'FAILED',
        };
    }

    /** @param array<string, mixed> $response */
    public static function send(
        array $response,
        int $status = 200,
        ?bool $outcomeSuccess = null,
        ?string $outcomeCode = null
    ): void {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');

        echo json_encode(
            self::withStatuses($response, $status, $outcomeSuccess, $outcomeCode),
            JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR
        );
    }
}
