<?php

declare(strict_types=1);

class ScenarioRunner
{
    private PDO $connection;
    private string $scenario;
    private string $mode;

    public function __construct(PDO $connection, string $scenario, string $mode)
    {
        if (!in_array($scenario, ['auth', 'numeric', 'union', 'errors', 'blind_bool', 'blind_time', 'order_by'], true)) {
            throw new InvalidArgumentException('Invalid execution scenario');
        }

        if (!in_array($mode, ['insecure', 'secure'], true)) {
            throw new InvalidArgumentException('Invalid execution mode');
        }

        $this->connection = $connection;
        $this->scenario = $scenario;
        $this->mode = $mode;
    }

    public function getScenario(): string
    {
        return $this->scenario;
    }

    public function getMode(): string
    {
        return $this->mode;
    }

    public function execute(string $query, array $parameters = []): array
    {
        $start = hrtime(true);

        try {
            if ($this->mode === 'secure') {
                $statement = $this->connection->prepare($query);
                $statement->execute($parameters);
            } else {
                $statement = $this->connection->query($query);
            }

            $data = $statement->fetchAll();
            $duration = (hrtime(true) - $start) / 1_000_000;

            return [
                'success' => true,
                'scenario' => $this->scenario,
                'mode' => $this->mode,
                'execution' => [
                    'query' => $query,
                    'parameters' => $parameters,
                    'duration_ms' => round($duration, 3),
                ],
                'data' => $data,
                'error' => null,
            ];
        } catch (PDOException $e) {
            $duration = (hrtime(true) - $start) / 1_000_000;

            error_log('SQL execution failed: ' . $e->getMessage());

            return [
                'success' => false,
                'scenario' => $this->scenario,
                'mode' => $this->mode,
                'execution' => [
                    'query' => $query,
                    'parameters' => $parameters,
                    'duration_ms' => round($duration, 3),
                ],
                'data' => null,
                'error' => [
                    'code' => 'SQL_ERROR',
                    'message' => $this->mode === 'insecure'
                        && $this->scenario === 'errors'
                        ? $e->getMessage()
                        : 'SQL execution failed',
                ],
            ];
        }
    }

    public function respond(array $response, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');

        echo json_encode(
            $response,
            JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR
        );
    }

    public function respondError(
        string $code,
        string $message,
        int $status = 400
    ): void {
        $this->respond([
            'success' => false,
            'scenario' => $this->scenario,
            'mode' => $this->mode,
            'execution' => null,
            'data' => null,
            'error' => [
                'code' => $code,
                'message' => $message,
            ],
        ], $status);
    }
}
