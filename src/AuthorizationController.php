<?php

declare(strict_types=1);

namespace SqliLab;

use InvalidArgumentException;
use JsonException;
use PDO;
use PDOException;
use PDOStatement;
use Throwable;

/**
 * @phpstan-type EndpointResult array{
 *     response: array<string, mixed>,
 *     status: int,
 *     outcome_success: bool,
 *     outcome_code: string
 * }
 */
final class AuthorizationController
{
    private ?string $currentQuery = null;
    /** @var array<int|string, array{0: mixed, 1: int}> */
    private array $currentParameters = [];
    private int $startedAt;

    public function __construct(public readonly PDO $connection)
    {
        $this->startedAt = hrtime(true);
    }

    /** @param callable(Mode, array<string, mixed>, self): EndpointResult $handle */
    public static function serve(callable $handle, bool $resetSessionBeforeRequest = false): void
    {
        session_start();

        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
            header('Allow: POST');
            self::sendError(null, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
            return;
        }

        if ($resetSessionBeforeRequest) {
            $_SESSION = [];
            session_regenerate_id(true);
        }

        $mode = null;
        $controller = null;

        try {
            $body = file_get_contents('php://input');
            $payload = json_decode($body === false ? '' : $body, true, 512, JSON_THROW_ON_ERROR);

            if (!is_array($payload)) {
                throw new InvalidArgumentException('Invalid JSON body');
            }

            $modeValue = $payload['mode'] ?? null;
            $mode = is_string($modeValue) ? Mode::tryFrom($modeValue) : null;

            if ($mode === null) {
                throw new InvalidArgumentException('Invalid execution mode');
            }

            $controller = new self(Database::getAuthorizationConnection());
            $result = $handle($mode, $payload, $controller);
            self::send($result);
        } catch (JsonException) {
            self::sendError($mode, 400, 'INVALID_JSON', 'Invalid JSON body');
        } catch (InvalidArgumentException $exception) {
            self::sendError($mode, 400, 'INVALID_INPUT', $exception->getMessage());
        } catch (PDOException $exception) {
            if ($controller === null || $mode === null) {
                error_log('Authorization endpoint failed: ' . $exception->getMessage());
                self::sendError($mode, 500, 'INITIALIZATION_ERROR', 'Initialization failed');
                return;
            }

            if ($controller->connection->inTransaction()) {
                $controller->connection->rollBack();
            }

            self::send($controller->sqlFailure($mode, $exception));
        } catch (Throwable $exception) {
            error_log('Authorization endpoint failed: ' . $exception->getMessage());
            self::sendError($mode, 500, 'INITIALIZATION_ERROR', 'Initialization failed');
        }
    }

    /** @param array{response: array<string, mixed>, status: int, outcome_success: bool, outcome_code: string} $result */
    private static function send(array $result): void
    {
        Response::send(
            $result['response'],
            $result['status'],
            $result['outcome_success'],
            $result['outcome_code']
        );
    }

    private static function sendError(?Mode $mode, int $status, string $code, string $message): void
    {
        Response::send([
            'success' => false,
            'scenario' => Scenario::AUTHORIZATION->value,
            'mode' => $mode?->value,
            'execution' => null,
            'data' => null,
            'error' => ['code' => $code, 'message' => $message],
        ], $status, false, $code);
    }

    /** @param array<string, mixed> $payload */
    public function requiredString(array $payload, string $key): string
    {
        $value = $payload[$key] ?? null;

        if (!is_string($value) || $value === '') {
            throw new InvalidArgumentException("Invalid or missing parameter: $key");
        }

        return $value;
    }

    /** @param list<string> $allowedColumns */
    public function allowOrderBy(string $input, array $allowedColumns): string
    {
        if (preg_match('/^([a-z_]+)\s+(ASC|DESC)$/i', trim($input), $matches) !== 1) {
            throw new InvalidArgumentException('Invalid ORDER BY expression');
        }

        $column = strtolower($matches[1]);
        $direction = strtoupper($matches[2]);

        if (!in_array($column, $allowedColumns, true)) {
            throw new InvalidArgumentException('Invalid ORDER BY column');
        }

        return "$column $direction";
    }

    public function userTable(Mode $mode): string
    {
        return $mode === Mode::INSECURE ? 'vuln_users' : 'users';
    }

    public function vulnerableUserExpression(string $expression): string
    {
        return preg_replace('/\busers\b/i', 'vuln_users', $expression) ?? $expression;
    }

    private function publicSql(string $query): string
    {
        return str_replace('vuln_users', 'users', $query);
    }

    /** @param array<int|string, array{0: mixed, 1: int}> $parameters */
    public function trace(string $query, array $parameters): void
    {
        $this->currentQuery = $this->publicSql($query);
        $this->currentParameters = $parameters;
    }

    public function directQuery(string $query): PDOStatement
    {
        $statement = $this->connection->query($query);

        if ($statement === false) {
            throw new PDOException('SQL query execution failed');
        }

        return $statement;
    }

    public function preparedQuery(string $query, int $userId): PDOStatement
    {
        $statement = $this->connection->prepare($query);
        $statement->bindValue(1, $userId, PDO::PARAM_INT);
        $statement->execute();

        return $statement;
    }

    /**
     * @param array<int, array<string, mixed>>|array<string, mixed>|null $data
     * @param array{code: string, message: string}|null $error
     * @return array{response: array<string, mixed>, status: int, outcome_success: bool, outcome_code: string}
     */
    public function result(
        Mode $mode,
        ?array $data,
        int $status,
        bool $outcomeSuccess,
        string $outcomeCode,
        ?array $error = null
    ): array {
        return [
            'response' => [
                'success' => true,
                'scenario' => Scenario::AUTHORIZATION->value,
                'mode' => $mode->value,
                'execution' => $this->currentQuery === null ? null : [
                    'query' => $this->currentQuery,
                    'parameters' => $this->currentParameters,
                    'duration_ms' => round((hrtime(true) - $this->startedAt) / 1_000_000, 3),
                ],
                'data' => $data,
                'error' => $error,
            ],
            'status' => $status,
            'outcome_success' => $outcomeSuccess,
            'outcome_code' => $outcomeCode,
        ];
    }

    /** @return array{response: array<string, mixed>, status: int, outcome_success: bool, outcome_code: string} */
    public function error(Mode $mode, int $status, string $code, string $message): array
    {
        return [
            'response' => [
                'success' => false,
                'scenario' => Scenario::AUTHORIZATION->value,
                'mode' => $mode->value,
                'execution' => null,
                'data' => null,
                'error' => ['code' => $code, 'message' => $message],
            ],
            'status' => $status,
            'outcome_success' => false,
            'outcome_code' => $code,
        ];
    }

    /** @return array{response: array<string, mixed>, status: int, outcome_success: bool, outcome_code: string} */
    private function sqlFailure(Mode $mode, PDOException $exception): array
    {
        $duplicate = ($exception->errorInfo[1] ?? null) === 1062;
        $code = 'SQL_ERROR';

        if ($duplicate) {
            $detail = $exception->errorInfo[2] ?? '';
            $key = is_string($detail) ? (explode('for key ', $detail, 2)[1] ?? '') : '';
            $key = trim($key, " '\"`");

            if ($key === 'username' || str_ends_with($key, '.username')) {
                $code = 'USERNAME_TAKEN';
            } elseif ($key === 'email' || str_ends_with($key, '.email')) {
                $code = 'EMAIL_TAKEN';
            } else {
                $code = 'ACCOUNT_EXISTS';
            }
        }

        return [
            'response' => [
                'success' => false,
                'scenario' => Scenario::AUTHORIZATION->value,
                'mode' => $mode->value,
                'execution' => $this->currentQuery === null ? null : [
                    'query' => $this->currentQuery,
                    'parameters' => $this->currentParameters,
                    'duration_ms' => round((hrtime(true) - $this->startedAt) / 1_000_000, 3),
                ],
                'data' => null,
                'error' => [
                    'code' => $code,
                    'message' => $mode === Mode::INSECURE
                        ? $this->publicSql($exception->getMessage())
                        : match ($code) {
                            'USERNAME_TAKEN' => "Ce nom d'utilisateur existe déjà.",
                            'EMAIL_TAKEN' => 'Cette adresse e-mail existe déjà.',
                            'ACCOUNT_EXISTS' => 'Ce compte existe déjà.',
                            default => "L'exécution SQL a échoué.",
                        },
                ],
            ],
            'status' => $duplicate ? 409 : 500,
            'outcome_success' => false,
            'outcome_code' => $code,
        ];
    }
}
