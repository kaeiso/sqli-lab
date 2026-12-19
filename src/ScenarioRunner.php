<?php

declare(strict_types=1);

namespace SqliLab;

use PDO;
use PDOException;

class ScenarioRunner
{
    private PDO $connection;
    private Scenario $scenario;
    private Mode $mode;

    public function __construct(PDO $connection, Scenario $scenario, Mode $mode)
    {
        $this->connection = $connection;
        $this->scenario = $scenario;
        $this->mode = $mode;
    }

    public static function create(Scenario $scenario, Mode $mode): self
    {
        return new self(Database::getConnection(), $scenario, $mode);
    }

    public function getScenario(): Scenario
    {
        return $this->scenario;
    }

    public function getMode(): Mode
    {
        return $this->mode;
    }

    /**
     * @param array<int|string, array{0: mixed, 1: int}> $parameters
     * @return array<string, mixed>
     */
    public function execute(string $query, array $parameters = []): array
    {
        $start = hrtime(true);

        $data = null;
        $error = null;

        try {
            if ($this->mode === Mode::SECURE) {
                $statement = $this->connection->prepare($query);

                if ($statement === false) {
                    throw new PDOException('SQL statement preparation failed');
                }

                foreach ($parameters as $index => [$value, $type]) {
                    $parameter = is_int($index) ? $index + 1 : $index;

                    $statement->bindValue(
                        $parameter,
                        $value,
                        $type
                    );
                }

                $statement->execute();
            } else {
                $statement = $this->connection->query($query);

                if ($statement === false) {
                    throw new PDOException('SQL query execution failed');
                }
            }

            $data = $statement->fetchAll();
        } catch (PDOException $e) {
            error_log('SQL execution failed: ' . $e->getMessage());

            $error = [
                'code' => 'SQL_ERROR',
                'message' => $this->mode === Mode::INSECURE
                    && $this->scenario === Scenario::ERRORS
                    ? $e->getMessage()
                    : 'SQL execution failed',
            ];
        }

        $duration = (hrtime(true) - $start) / 1_000_000;

        return [
            'success' => $error === null,
            'scenario' => $this->scenario->value,
            'mode' => $this->mode->value,
            'execution' => [
                'query' => $query,
                'parameters' => $parameters,
                'duration_ms' => round($duration, 3),
            ],
            'data' => $data,
            'error' => $error,
        ];
    }

    /** @param array<string, mixed> $response */
    public static function respond(array $response, int $status = 200): void
    {
        Response::send($response, $status);
    }

    public static function respondError(
        Scenario $scenario,
        ?Mode $mode,
        string $code,
        string $message,
        int $status = 400
    ): void {
        self::respond([
            'success' => false,
            'scenario' => $scenario->value,
            'mode' => $mode?->value,
            'execution' => null,
            'data' => null,
            'error' => [
                'code' => $code,
                'message' => $message,
            ],
        ], $status);
    }
}
