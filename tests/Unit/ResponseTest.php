<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Response;

#[CoversClass(Response::class)]
final class ResponseTest extends TestCase
{
    public function testSeparatesTransportExecutionAndBusinessStatuses(): void
    {
        $response = Response::withStatuses([
            'success' => true,
            'scenario' => 'auth',
            'mode' => 'secure',
            'execution' => [
                'query' => 'SELECT 1',
                'parameters' => [],
                'duration_ms' => 0.1,
            ],
            'data' => ['authenticated' => false],
            'error' => null,
        ], 401, false, 'INVALID_CREDENTIALS');

        self::assertFalse($response['transport']['success']);
        self::assertSame(401, $response['transport']['status']);
        self::assertTrue($response['execution']['success']);
        self::assertFalse($response['outcome']['success']);
        self::assertSame('INVALID_CREDENTIALS', $response['outcome']['code']);
    }

    public function testLeavesNonEnvelopeResponsesUnchanged(): void
    {
        self::assertSame(
            ['message' => 'ok'],
            Response::withStatuses(['message' => 'ok'], 200)
        );
    }

    public function testUsesForbiddenAsDefaultOutcomeForHttp403(): void
    {
        $response = Response::withStatuses([
            'success' => true,
            'scenario' => 'authorization',
            'execution' => null,
        ], 403);

        self::assertFalse($response['transport']['success']);
        self::assertFalse($response['outcome']['success']);
        self::assertSame('FORBIDDEN', $response['outcome']['code']);
    }
}
