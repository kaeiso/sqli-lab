<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';

use SqliLab\Mode;
use SqliLab\Request;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

$scenario = Scenario::NUMERIC;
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
    $id = $request->getString('id');

    if (
        $mode === Mode::SECURE
        && filter_var($id, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]) === false
    ) {
        throw new InvalidArgumentException('Invalid account ID');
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
    $query = "SELECT id, user_id, account_number, balance, type
              FROM accounts
              WHERE id = $id";

    $response = $runner->execute($query);
} else {
    $query = "SELECT id, user_id, account_number, balance, type
              FROM accounts
              WHERE id = ?";

    $response = $runner->execute($query, [
        [$id, PDO::PARAM_INT],
    ]);
}

$status = match (true) {
    !$response['success'] => 500,
    $response['data'] === [] => 404,
    default => 200,
};

ScenarioRunner::respond($response, $status);
