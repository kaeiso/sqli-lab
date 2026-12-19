<?php

declare(strict_types=1);

namespace SqliLab\Tests\Integration;

use PDO;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Database;

#[CoversClass(Database::class)]
final class DatabaseTest extends TestCase
{
    public function testConnectionUsesRequiredPdoAttributes(): void
    {
        $connection = Database::getConnection();

        self::assertSame(PDO::ERRMODE_EXCEPTION, $connection->getAttribute(PDO::ATTR_ERRMODE));
        self::assertSame(PDO::FETCH_ASSOC, $connection->getAttribute(PDO::ATTR_DEFAULT_FETCH_MODE));
        self::assertFalse($connection->getAttribute(PDO::ATTR_EMULATE_PREPARES));
        self::assertStringContainsString(
            'mysql',
            strtolower((string) $connection->getAttribute(PDO::ATTR_DRIVER_NAME))
        );
    }

    public function testConnectionIsReused(): void
    {
        self::assertSame(Database::getConnection(), Database::getConnection());
    }

    public function testConnectionUsesUtf8mb4(): void
    {
        $charset = Database::getConnection()
            ->query("SHOW VARIABLES LIKE 'character_set_connection'")
            ->fetch();

        self::assertSame('utf8mb4', $charset['Value']);
    }
}
