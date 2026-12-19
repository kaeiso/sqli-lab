<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Mode;

#[CoversClass(Mode::class)]
final class ModeTest extends TestCase
{
    public function testAllExpectedModesExist(): void
    {
        self::assertSame(
            ['insecure', 'secure'],
            array_column(Mode::cases(), 'value')
        );
    }

    public function testTryFromRejectsUnknownMode(): void
    {
        self::assertNull(Mode::tryFrom('unknown'));
    }
}
