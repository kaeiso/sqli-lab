<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';

use SqliLab\Mode;
use SqliLab\Request;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

$scenario = Scenario::BLIND_BOOL;
$mode = null;

$request = new Request();

if ($request->getMethod() !== 'POST') {
    header('Allow: POST');

    ScenarioRunner::respondError(
        $scenario,
        $mode,
        'METHOD_NOT_ALLOWED',
        'Method not allowed',
        405
    );
    exit;
}

try {
    $request->parseJson();

    $mode = $request->getMode();
    $senderId = $request->getString('sender_id');
    $receiverId = $request->getString('receiver_id');

    if ($mode === Mode::SECURE) {
        $integerOptions = ['options' => ['min_range' => 1]];

        if (
            filter_var($senderId, FILTER_VALIDATE_INT, $integerOptions) === false
            || filter_var($receiverId, FILTER_VALIDATE_INT, $integerOptions) === false
        ) {
            throw new InvalidArgumentException('Invalid account ID');
        }
    }
} catch (JsonException $e) {
    ScenarioRunner::respondError(
        $scenario,
        $mode,
        'INVALID_JSON',
        'Invalid JSON body'
    );
    exit;
} catch (InvalidArgumentException $e) {
    ScenarioRunner::respondError(
        $scenario,
        $mode,
        'INVALID_INPUT',
        $e->getMessage()
    );
    exit;
}

try {
    $runner = ScenarioRunner::create($scenario, $mode);
} catch (Exception $e) {
    error_log('Initialization failed: ' . $e->getMessage());

    ScenarioRunner::respondError(
        $scenario,
        $mode,
        'INITIALIZATION_ERROR',
        'Initialization failed',
        500
    );
    exit;
}

if ($mode === Mode::INSECURE) {
    $query = "SELECT id
              FROM transactions
              WHERE sender_id = $senderId
              AND receiver_id = $receiverId";

    $response = $runner->execute($query);
} else {
    $query = "SELECT id
              FROM transactions
              WHERE sender_id = ?
              AND receiver_id = ?";

    $response = $runner->execute(
        $query,
        [
            [$senderId, PDO::PARAM_INT],
            [$receiverId, PDO::PARAM_INT],
        ]
    );
}

if (!$response['success']) {
    ScenarioRunner::respond($response, 500);
    exit;
}

$response['data'] = [
    'exists' => $response['data'] !== [],
];

ScenarioRunner::respond($response);
