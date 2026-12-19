<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';

use SqliLab\Mode;
use SqliLab\Request;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

$scenario = Scenario::AUTH;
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
    $username = $request->getString('username');
    $password = $request->getString('password');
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
    $query = "SELECT id, username, email, password, role
              FROM vuln_users
              WHERE username = '$username'
              AND password = '$password'";

    $response = $runner->execute($query);
} else {
    $query = "SELECT id, username, email, role, password_hash
              FROM users
              WHERE username = ?";

    $response = $runner->execute($query, [
        [$username, PDO::PARAM_STR],
    ]);
}

if (!$response['success']) {
    ScenarioRunner::respond($response, 500);
    exit;
}

$user = $response['data'][0] ?? null;
$sqlRows = $response['data'];
$authenticated = false;

if ($user !== null) {
    if ($mode === Mode::INSECURE) {
        $authenticated = true;
    } else {
        $authenticated = password_verify(
            $password,
            $user['password_hash']
        );
    }
}

$response['data'] = [
    'authenticated' => $authenticated,
    'user' => $authenticated ? $user : null,
];
$response['sql_result'] = $authenticated ? $sqlRows : null;

ScenarioRunner::respond($response, $authenticated ? 200 : 401);
