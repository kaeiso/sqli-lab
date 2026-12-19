<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/vendor/autoload.php';

use SqliLab\AuthorizationController;
use SqliLab\Mode;
use SqliLab\Scenario;

AuthorizationController::serve(
    /** @param array<string, mixed> $payload */
    function (Mode $mode, array $payload, AuthorizationController $controller): array {
        $_SESSION = [];

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }

        return [
            'response' => [
                'success' => true,
                'scenario' => Scenario::AUTHORIZATION->value,
                'mode' => $mode->value,
                'execution' => null,
                'data' => ['authenticated' => false],
                'error' => null,
            ],
            'status' => 200,
            'outcome_success' => true,
            'outcome_code' => 'SIGNED_OUT',
        ];
    }
);
