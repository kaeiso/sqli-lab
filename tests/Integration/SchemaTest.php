<?php

declare(strict_types=1);

namespace SqliLab\Tests\Integration;

use PDO;
use PDOException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use SqliLab\Database;

final class SchemaTest extends TestCase
{
    private PDO $connection;

    protected function setUp(): void
    {
        $this->connection = Database::getConnection();
        $this->connection->beginTransaction();
    }

    protected function tearDown(): void
    {
        if ($this->connection->inTransaction()) {
            $this->connection->rollBack();
        }
    }

    public function testExpectedTablesExist(): void
    {
        $tables = $this->connection->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
        sort($tables);

        self::assertSame(
            ['accounts', 'transactions', 'users', 'vuln_users'],
            $tables
        );
    }

    /** @return iterable<string, array{string, int}> */
    public static function tableCounts(): iterable
    {
        yield 'vulnerable users' => ['vuln_users', 7];
        yield 'secure users' => ['users', 7];
        yield 'accounts' => ['accounts', 12];
        yield 'transactions' => ['transactions', 20];
    }

    #[DataProvider('tableCounts')]
    public function testSeedContainsExpectedRows(string $table, int $expected): void
    {
        $count = $this->connection->query("SELECT COUNT(*) FROM `$table`")->fetchColumn();

        self::assertSame($expected, (int) $count);
    }

    public function testVulnerableAndSecureUsersRemainSeparated(): void
    {
        $vulnerable = $this->connection
            ->query("SELECT password FROM vuln_users WHERE username = 'admin'")
            ->fetchColumn();
        $secure = $this->connection
            ->query("SELECT password_hash FROM users WHERE username = 'admin'")
            ->fetchColumn();

        self::assertSame('Admin@123!', $vulnerable);
        self::assertNotSame('Admin@123!', $secure);
        self::assertTrue(password_verify('Admin@123!', (string) $secure));
    }

    public function testEverySecurePasswordMatchesItsFixture(): void
    {
        $passwords = [
            'admin' => 'Admin@123!',
            'ahmed' => 'Ahmed@123!',
            'sarah' => 'Sarah@123!',
            'yasmine' => 'Yasmine@123!',
            'amine' => 'Amine@123!',
            'sofiane' => 'Sofiane@123!',
            'ines' => 'Ines@123!',
        ];
        $users = $this->connection
            ->query('SELECT username, password_hash FROM users')
            ->fetchAll();

        self::assertCount(count($passwords), $users);

        foreach ($users as $user) {
            self::assertArrayHasKey($user['username'], $passwords);
            self::assertTrue(
                password_verify($passwords[$user['username']], $user['password_hash']),
                "Password fixture does not match for {$user['username']}"
            );
        }
    }

    public function testAccountForeignKeyRejectsUnknownUser(): void
    {
        $this->expectException(PDOException::class);

        $this->connection->exec(
            "INSERT INTO accounts (user_id, account_number, balance, type)
             VALUES (999999, 'LAB-INVALID-USER', 1.00, 'checking')"
        );
    }

    public function testTransactionForeignKeysRejectUnknownAccount(): void
    {
        $this->expectException(PDOException::class);

        $this->connection->exec(
            "INSERT INTO transactions (sender_id, receiver_id, amount)
             VALUES (999999, 1, 1.00)"
        );
    }

    public function testTransactionAmountMustBePositive(): void
    {
        $this->expectException(PDOException::class);

        $this->connection->exec(
            'INSERT INTO transactions (sender_id, receiver_id, amount)
             VALUES (1, 2, 0.00)'
        );
    }

    public function testTransactionAccountsMustDiffer(): void
    {
        $this->expectException(PDOException::class);

        $this->connection->exec(
            'INSERT INTO transactions (sender_id, receiver_id, amount)
             VALUES (1, 1, 1.00)'
        );
    }

    public function testUniqueAccountNumberIsEnforced(): void
    {
        $this->expectException(PDOException::class);

        $this->connection->exec(
            "INSERT INTO accounts (user_id, account_number, balance, type)
             VALUES (2, 'LAB100002000135', 1.00, 'checking')"
        );
    }
}
