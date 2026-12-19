<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Scenario;

#[CoversClass(Scenario::class)]
final class ScenarioTest extends TestCase
{
    public function testAllExpectedScenariosExist(): void
    {
        self::assertSame(
            [
                'auth',
                'numeric',
                'union',
                'errors',
                'blind_bool',
                'blind_time',
                'order_by',
                'authorization',
            ],
            array_column(Scenario::cases(), 'value')
        );
    }

    public function testTryFromRejectsUnknownScenario(): void
    {
        self::assertNull(Scenario::tryFrom('unknown'));
    }
}
