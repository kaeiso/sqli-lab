<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use PDO;
use PDOException;
use PDOStatement;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Mode;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

#[CoversClass(ScenarioRunner::class)]
final class ScenarioRunnerTest extends TestCase
{
    public function testConstructorExposesScenarioAndMode(): void
    {
        $runner = new ScenarioRunner(
            $this->createStub(PDO::class),
            Scenario::NUMERIC,
            Mode::SECURE
        );

        self::assertSame(Scenario::NUMERIC, $runner->getScenario());
        self::assertSame(Mode::SECURE, $runner->getMode());
    }

    public function testInsecureExecutionUsesDirectQuery(): void
    {
        $query = 'SELECT id FROM accounts';
        $rows = [['id' => 1], ['id' => 2]];
        $statement = $this->createMock(PDOStatement::class);
        $statement->expects($this->once())
            ->method('fetchAll')
            ->willReturn($rows);

        $connection = $this->createMock(PDO::class);
        $connection->expects($this->once())
            ->method('query')
            ->with($query)
            ->willReturn($statement);
        $connection->expects($this->never())->method('prepare');

        $response = (new ScenarioRunner(
            $connection,
            Scenario::NUMERIC,
            Mode::INSECURE
        ))->execute($query);

        self::assertTrue($response['success']);
        self::assertSame('numeric', $response['scenario']);
        self::assertSame('insecure', $response['mode']);
        self::assertSame($rows, $response['data']);
        self::assertNull($response['error']);
        self::assertSame($query, $response['execution']['query']);
        self::assertSame([], $response['execution']['parameters']);
        self::assertIsFloat($response['execution']['duration_ms']);
        self::assertGreaterThanOrEqual(0, $response['execution']['duration_ms']);
    }

    public function testSecureExecutionBindsPositionalParametersWithExplicitTypes(): void
    {
        $query = 'SELECT id FROM accounts WHERE id = ? AND type = ?';
        $parameters = [
            ['1', PDO::PARAM_INT],
            ['checking', PDO::PARAM_STR],
        ];
        $bindings = [];

        $statement = $this->createMock(PDOStatement::class);
        $statement->method('bindValue')
            ->willReturnCallback(
                static function (int|string $parameter, mixed $value, int $type) use (&$bindings): bool {
                    $bindings[] = [$parameter, $value, $type];
                    return true;
                }
            );
        $statement->expects($this->once())->method('execute')->willReturn(true);
        $statement->expects($this->once())
            ->method('fetchAll')
            ->willReturn([['id' => 1]]);

        $connection = $this->createMock(PDO::class);
        $connection->expects($this->once())
            ->method('prepare')
            ->with($query)
            ->willReturn($statement);
        $connection->expects($this->never())->method('query');

        $response = (new ScenarioRunner(
            $connection,
            Scenario::NUMERIC,
            Mode::SECURE
        ))->execute($query, $parameters);

        self::assertSame(
            [
                [1, '1', PDO::PARAM_INT],
                [2, 'checking', PDO::PARAM_STR],
            ],
            $bindings
        );
        self::assertTrue($response['success']);
        self::assertSame($parameters, $response['execution']['parameters']);
    }

    public function testSecureExecutionSupportsNamedParameters(): void
    {
        $query = 'SELECT id FROM users WHERE username = :username';
        $bindings = [];
        $statement = $this->createStub(PDOStatement::class);
        $statement->method('bindValue')
            ->willReturnCallback(
                static function (int|string $parameter, mixed $value, int $type) use (&$bindings): bool {
                    $bindings[] = [$parameter, $value, $type];
                    return true;
                }
            );
        $statement->method('execute')->willReturn(true);
        $statement->method('fetchAll')->willReturn([]);

        $connection = $this->createStub(PDO::class);
        $connection->method('prepare')->willReturn($statement);

        (new ScenarioRunner(
            $connection,
            Scenario::AUTH,
            Mode::SECURE
        ))->execute($query, [':username' => ['admin', PDO::PARAM_STR]]);

        self::assertSame(
            [[':username', 'admin', PDO::PARAM_STR]],
            $bindings
        );
    }

    public function testFailedPreparationReturnsGenericError(): void
    {
        $connection = $this->createStub(PDO::class);
        $connection->method('prepare')->willReturn(false);

        $response = (new ScenarioRunner(
            $connection,
            Scenario::AUTH,
            Mode::SECURE
        ))->execute('INVALID');

        self::assertFalse($response['success']);
        self::assertNull($response['data']);
        self::assertSame(
            ['code' => 'SQL_ERROR', 'message' => 'SQL execution failed'],
            $response['error']
        );
    }

    public function testFailedDirectQueryReturnsGenericErrorOutsideErrorScenario(): void
    {
        $connection = $this->createStub(PDO::class);
        $connection->method('query')->willReturn(false);

        $response = (new ScenarioRunner(
            $connection,
            Scenario::UNION,
            Mode::INSECURE
        ))->execute('INVALID');

        self::assertFalse($response['success']);
        self::assertSame('SQL execution failed', $response['error']['message']);
    }

    public function testInsecureErrorScenarioExposesDatabaseException(): void
    {
        $connection = $this->createStub(PDO::class);
        $connection->method('query')
            ->willThrowException(new PDOException('Sensitive SQL syntax details'));

        $response = (new ScenarioRunner(
            $connection,
            Scenario::ERRORS,
            Mode::INSECURE
        ))->execute('INVALID');

        self::assertFalse($response['success']);
        self::assertSame('Sensitive SQL syntax details', $response['error']['message']);
    }

    public function testSecureErrorScenarioHidesDatabaseException(): void
    {
        $connection = $this->createStub(PDO::class);
        $connection->method('prepare')
            ->willThrowException(new PDOException('Sensitive SQL syntax details'));

        $response = (new ScenarioRunner(
            $connection,
            Scenario::ERRORS,
            Mode::SECURE
        ))->execute('INVALID');

        self::assertFalse($response['success']);
        self::assertSame('SQL execution failed', $response['error']['message']);
    }

    public function testRespondSerializesUnicodeAndSetsStatus(): void
    {
        ob_start();
        ScenarioRunner::respond(['message' => 'Épargne'], 201);
        $output = ob_get_clean();

        self::assertSame(201, http_response_code());
        self::assertSame('{"message":"Épargne"}', $output);
    }

    public function testRespondSubstitutesInvalidUtf8(): void
    {
        ob_start();
        ScenarioRunner::respond(['value' => "\xB1\x31"]);
        $output = ob_get_clean();

        self::assertNotFalse($output);
        self::assertSame(['value' => "�1"], json_decode($output, true));
    }

    public function testRespondErrorWithNullModeUsesExpectedEnvelope(): void
    {
        ob_start();
        ScenarioRunner::respondError(
            Scenario::AUTH,
            null,
            'INVALID_JSON',
            'Invalid JSON body',
            400
        );
        $output = ob_get_clean();

        self::assertSame(400, http_response_code());
        self::assertSame(
            [
                'success' => false,
                'scenario' => 'auth',
                'mode' => null,
                'execution' => null,
                'data' => null,
                'error' => [
                    'code' => 'INVALID_JSON',
                    'message' => 'Invalid JSON body',
                ],
                'transport' => [
                    'success' => false,
                    'status' => 400,
                ],
                'outcome' => [
                    'success' => false,
                    'code' => 'INVALID_JSON',
                ],
            ],
            json_decode((string) $output, true)
        );
    }

    public function testRespondErrorIncludesMode(): void
    {
        ob_start();
        ScenarioRunner::respondError(
            Scenario::NUMERIC,
            Mode::SECURE,
            'INVALID_INPUT',
            'Invalid account ID'
        );
        $output = ob_get_clean();

        self::assertSame('secure', json_decode((string) $output, true)['mode']);
    }
}
