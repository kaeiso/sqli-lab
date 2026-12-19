<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/vendor/autoload.php';

use SqliLab\AuthorizationController;
use SqliLab\Mode;

AuthorizationController::serve(
    /** @param array<string, mixed> $payload */
    function (Mode $mode, array $payload, AuthorizationController $controller): array {
        $userId = $_SESSION['user_id'] ?? null;
        $username = $_SESSION['username'] ?? null;
        $role = $_SESSION['role'] ?? null;
        $authMode = $_SESSION['auth_mode'] ?? null;
        $active = is_int($userId)
            && is_string($username)
            && is_string($role)
            && is_string($authMode)
            && Mode::tryFrom($authMode) !== null;

        return $controller->result($mode, [
            'authenticated' => $active,
            'mode' => $active ? $authMode : null,
            'user' => $active ? [
                'id' => $userId,
                'username' => $username,
                'role' => $role,
            ] : null,
        ], 200, true, $active ? 'SESSION_ACTIVE' : 'SESSION_INACTIVE');
    }
);
