<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/vendor/autoload.php';

use SqliLab\AuthorizationController;
use SqliLab\Mode;

AuthorizationController::serve(
    /** @param array<string, mixed> $payload */
    function (Mode $mode, array $payload, AuthorizationController $controller): array {
        $createAccount = static function (PDO $connection, int $userId, string $type): int {
            $number = sprintf('LAB-%s-%010d', $type === 'checking' ? 'CURRENT' : 'SAVINGS', $userId);
            $statement = $connection->prepare(
                'INSERT INTO accounts (user_id, account_number, balance, type) VALUES (?, ?, 0.00, ?)'
            );
            $statement->execute([$userId, $number, $type]);

            return (int) $connection->lastInsertId();
        };

        $adminFundingAccount = static function (AuthorizationController $controller, Mode $mode): int {
            $userTable = $controller->userTable($mode);
            $statement = $controller->directQuery(
                "SELECT a.id FROM accounts a INNER JOIN $userTable u ON u.id = a.user_id
                 WHERE u.role = 'admin' AND a.type = 'checking' ORDER BY a.id LIMIT 1 FOR UPDATE"
            );
            $accountId = $statement->fetchColumn();

            if ($accountId === false) {
                throw new PDOException('Admin funding account is missing');
            }

            return (int) $accountId;
        };

        $transferFunds = static function (
            PDO $connection,
            int $senderId,
            int $receiverId,
            string $description
        ): void {
            $debit = $connection->prepare(
                'UPDATE accounts SET balance = balance - 10000.00 WHERE id = ? AND balance >= 10000.00'
            );
            $debit->execute([$senderId]);

            if ($debit->rowCount() !== 1) {
                throw new PDOException('Funding account has insufficient funds');
            }

            $connection->prepare('UPDATE accounts SET balance = balance + 10000.00 WHERE id = ?')
                ->execute([$receiverId]);

            $statement = $connection->prepare(
                'INSERT INTO transactions (sender_id, receiver_id, amount, description) VALUES (?, ?, 10000.00, ?)'
            );
            $statement->execute([$senderId, $receiverId, $description]);
        };

        $username = $controller->requiredString($payload, 'username');
        $email = $controller->requiredString($payload, 'email');
        $password = $controller->requiredString($payload, 'password');
        $requestedRole = $controller->requiredString($payload, 'role');

        if (preg_match('/^[a-zA-Z0-9_]{3,50}$/', $username) !== 1) {
            throw new InvalidArgumentException('Invalid registration username');
        }

        if (strlen($email) > 150 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException('Invalid registration email');
        }

        if (strlen($password) < 8 || strlen($password) > 64) {
            throw new InvalidArgumentException('Invalid registration password');
        }

        if (!in_array($requestedRole, ['customer', 'admin'], true)) {
            throw new InvalidArgumentException('Invalid registration role');
        }

        $passwordHash = password_hash($password, PASSWORD_ARGON2ID);
        $vulnerableQuery = 'INSERT INTO vuln_users (id, username, email, password, role) VALUES (?, ?, ?, ?, ?)';
        $secureQuery = "INSERT INTO users (id, username, email, password_hash, role) VALUES (?, ?, ?, ?, 'customer')";
        $trace = 'INSERT INTO registration_ids () VALUES ();' . "\n"
            . $vulnerableQuery . ';' . "\n"
            . $secureQuery . ';' . "\n"
            . 'INSERT INTO accounts (...) VALUES (..., 0.00, checking);' . "\n"
            . 'INSERT INTO accounts (...) VALUES (..., 0.00, savings);' . "\n"
            . 'transferFunds(admin, checking, 10000.00);' . "\n"
            . 'transferFunds(checking, savings, 10000.00);';
        $connection = $controller->connection;
        $connection->beginTransaction();
        $connection->exec('INSERT INTO registration_ids () VALUES ()');
        $userId = (int) $connection->lastInsertId();
        $controller->trace($trace, [
            [$userId, PDO::PARAM_INT],
            [$username, PDO::PARAM_STR],
            [$email, PDO::PARAM_STR],
            [$password, PDO::PARAM_STR],
            [$requestedRole, PDO::PARAM_STR],
            [$userId, PDO::PARAM_INT],
            [$username, PDO::PARAM_STR],
            [$email, PDO::PARAM_STR],
            [$passwordHash, PDO::PARAM_STR],
        ]);

        $connection->prepare($vulnerableQuery)->execute([$userId, $username, $email, $password, $requestedRole]);
        $connection->prepare($secureQuery)->execute([$userId, $username, $email, $passwordHash]);
        $checkingId = $createAccount($connection, $userId, 'checking');
        $savingsId = $createAccount($connection, $userId, 'savings');
        $adminAccountId = $adminFundingAccount($controller, $mode);

        $transferFunds($connection, $adminAccountId, $checkingId, 'Dotation initiale à l’ouverture du compte courant');
        $transferFunds($connection, $checkingId, $savingsId, "Transfert initial vers le compte d'épargne");
        $connection->commit();

        $lookup = $connection->prepare('SELECT * FROM ' . $controller->userTable($mode) . ' WHERE id = ?');
        $lookup->execute([$userId]);

        return $controller->result($mode, $lookup->fetchAll(), 201, true, 'ACCOUNT_CREATED');
    }
);
