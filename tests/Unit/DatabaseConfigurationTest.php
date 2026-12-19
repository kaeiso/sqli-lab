<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use Dotenv\Exception\ValidationException;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;
use SqliLab\Database;

#[CoversClass(Database::class)]
final class DatabaseConfigurationTest extends TestCase
{
    #[RunInSeparateProcess]
    public function testEmptyRequiredVariableIsRejected(): void
    {
        $this->setDatabaseEnvironment('');

        $this->expectException(ValidationException::class);
        Database::getConnection();
    }

    #[RunInSeparateProcess]
    public function testNonIntegerPortIsRejected(): void
    {
        $this->setDatabaseEnvironment('password', 'invalid');

        $this->expectException(ValidationException::class);
        Database::getConnection();
    }

    private function setDatabaseEnvironment(
        string $password,
        string $port = '3306'
    ): void {
        $values = [
            'DB_HOST' => '127.0.0.1',
            'DB_PORT' => $port,
            'DB_NAME' => 'sqli-lab',
            'DB_USER' => 'labuser',
            'DB_PASSWORD' => $password,
        ];

        foreach ($values as $key => $value) {
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
        }
    }
}
