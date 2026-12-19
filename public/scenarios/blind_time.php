<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';

use SqliLab\Mode;
use SqliLab\Request;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

$scenario = Scenario::BLIND_TIME;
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
    $email = $request->getString('email');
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
              FROM users
              WHERE email = '$email'";

    $response = $runner->execute($query);
} else {
    $query = "SELECT id
              FROM users
              WHERE email = ?";

    $response = $runner->execute($query, [
        [$email, PDO::PARAM_STR],
    ]);
}

if (!$response['success']) {
    ScenarioRunner::respond($response, 500);
    exit;
}

$response['data'] = [
    'request_received' => true,
];

ScenarioRunner::respond($response);
