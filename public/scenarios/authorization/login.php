<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/vendor/autoload.php';

use SqliLab\AuthorizationController;
use SqliLab\Mode;

AuthorizationController::serve(
    /** @param array<string, mixed> $payload */
    function (Mode $mode, array $payload, AuthorizationController $controller): array {
        $username = $controller->requiredString($payload, 'username');
        $password = $controller->requiredString($payload, 'password');

        if ($mode === Mode::INSECURE) {
            $query = "SELECT * FROM vuln_users WHERE username = '$username' AND password = '$password'";
            $controller->trace($query, []);
            $user = $controller->directQuery($query)->fetch();
        } else {
            $query = 'SELECT * FROM users WHERE username = ?';
            $controller->trace($query, [[$username, PDO::PARAM_STR]]);
            $statement = $controller->connection->prepare($query);
            $statement->bindValue(1, $username, PDO::PARAM_STR);
            $statement->execute();
            $user = $statement->fetch();

            if (
                $user !== false
                && (!is_string($user['password_hash']) || !password_verify($password, $user['password_hash']))
            ) {
                $user = false;
            }
        }

        if ($user === false) {
            return $controller->result(
                $mode,
                null,
                401,
                false,
                'INVALID_CREDENTIALS',
                ['code' => 'INVALID_CREDENTIALS', 'message' => "Nom d'utilisateur ou mot de passe incorrect."]
            );
        }

        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['username'] = (string) $user['username'];
        $_SESSION['role'] = (string) $user['role'];
        $_SESSION['auth_mode'] = $mode->value;

        return $controller->result($mode, [$user], 200, true, 'AUTHENTICATED');
    },
    resetSessionBeforeRequest: true
);
