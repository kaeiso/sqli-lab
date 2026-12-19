<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';

use SqliLab\Mode;
use SqliLab\Request;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

$scenario = Scenario::ORDER_BY;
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
    $sort = $request->getString('sort');
    $direction = $request->getString('direction');

    if ($mode === Mode::SECURE) {
        $allowedSorts = ['id', 'user_id', 'account_number', 'type', 'created_at'];
        $allowedDirections = ['ASC', 'DESC'];
        $direction = strtoupper($direction);

        if (!in_array($sort, $allowedSorts, true)) {
            throw new InvalidArgumentException('Invalid sort field');
        }

        if (!in_array($direction, $allowedDirections, true)) {
            throw new InvalidArgumentException('Invalid sort direction');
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

$query = "SELECT id, user_id, account_number, type
          FROM accounts
          ORDER BY $sort $direction";

$response = $runner->execute($query);

ScenarioRunner::respond($response, $response['success'] ? 200 : 500);
