<?php

declare(strict_types=1);

namespace SqliLab\Tests\Integration;

use PDO;
use PHPUnit\Framework\TestCase;
use SqliLab\Database;

final class AuthorizationSchemaTest extends TestCase
{
    private PDO $connection;

    protected function setUp(): void
    {
        $this->connection = Database::getAuthorizationConnection();
        $this->connection->beginTransaction();
    }

    protected function tearDown(): void
    {
        if ($this->connection->inTransaction()) {
            $this->connection->rollBack();
        }
    }

    public function testAuthorizationDatabaseContainsItsDomainTablesAndSharedIdSequence(): void
    {
        $tables = $this->connection->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
        sort($tables);

        self::assertSame(['accounts', 'registration_ids', 'transactions', 'users', 'vuln_users'], $tables);
    }

    public function testUserTablesSeparatePlainAndHashedPasswords(): void
    {
        $secureColumns = $this->connection->query('SHOW COLUMNS FROM users')->fetchAll(PDO::FETCH_COLUMN);
        $vulnerableColumns = $this->connection->query('SHOW COLUMNS FROM vuln_users')->fetchAll(PDO::FETCH_COLUMN);

        self::assertNotContains('password', $secureColumns);
        self::assertContains('password_hash', $secureColumns);
        self::assertContains('password', $vulnerableColumns);
        self::assertNotContains('password_hash', $vulnerableColumns);

        $secureAdmin = $this->connection->query(
            "SELECT password_hash, role FROM users WHERE username = 'admin'"
        )->fetch();
        $vulnerableAdmin = $this->connection->query(
            "SELECT password, role FROM vuln_users WHERE username = 'admin'"
        )->fetch();

        self::assertTrue(password_verify('Admin@123!', $secureAdmin['password_hash']));
        self::assertSame('Admin@123!', $vulnerableAdmin['password']);
        self::assertSame('admin', $secureAdmin['role']);
        self::assertSame('admin', $vulnerableAdmin['role']);
    }

    public function testAdminFundingAccountExists(): void
    {
        $account = $this->connection->query(
            "SELECT a.balance, a.type FROM accounts a
             INNER JOIN users u ON u.id = a.user_id
             WHERE u.role = 'admin' ORDER BY a.id LIMIT 1"
        )->fetch();

        self::assertSame('checking', $account['type']);
        self::assertGreaterThanOrEqual(10000.0, (float) $account['balance']);
    }
}
