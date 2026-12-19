<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/vendor/autoload.php';

use SqliLab\AuthorizationController;
use SqliLab\Mode;

AuthorizationController::serve(
    /** @param array<string, mixed> $payload */
    function (Mode $mode, array $payload, AuthorizationController $controller): array {
        $userId = $controller->requiredString($payload, 'user_id');
        $orderByInput = $controller->requiredString($payload, 'order_by');
        $sessionUserId = $_SESSION['user_id'] ?? null;

        if (!is_int($sessionUserId) || ($_SESSION['auth_mode'] ?? null) !== $mode->value) {
            return $controller->error(
                $mode,
                401,
                'AUTHENTICATION_REQUIRED',
                'Une authentification est requise dans le mode actif.'
            );
        }

        if ($mode === Mode::INSECURE) {
            $expression = $controller->vulnerableUserExpression($userId);
            $query = "SELECT DISTINCT t.* FROM transactions t
                      INNER JOIN accounts a ON a.id = t.sender_id OR a.id = t.receiver_id
                      WHERE a.user_id = $expression ORDER BY $orderByInput";
            $controller->trace($query, []);
            $rows = $controller->directQuery($query)->fetchAll();
        } else {
            $requestedId = filter_var($userId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if ($requestedId === false) {
                throw new InvalidArgumentException('Invalid user identifier');
            }

            if ($requestedId !== $sessionUserId) {
                return $controller->error(
                    $mode,
                    403,
                    'FORBIDDEN',
                    "Vous n'êtes pas autorisé à consulter les ressources de cet utilisateur."
                );
            }

            $orderBy = $controller->allowOrderBy($orderByInput, [
                'id', 'sender_id', 'receiver_id', 'description', 'created_at',
            ]);
            $query = "SELECT DISTINCT t.* FROM transactions t
                      INNER JOIN accounts a ON a.id = t.sender_id OR a.id = t.receiver_id
                      WHERE a.user_id = ? ORDER BY t.$orderBy";
            $controller->trace($query, [[$sessionUserId, PDO::PARAM_INT]]);
            $rows = $controller->preparedQuery($query, $sessionUserId)->fetchAll();
        }

        return $controller->result($mode, $rows, 200, true, 'TRANSACTIONS_READ');
    }
);
