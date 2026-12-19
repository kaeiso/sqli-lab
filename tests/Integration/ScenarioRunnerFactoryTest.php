<?php

declare(strict_types=1);

namespace SqliLab\Tests\Integration;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Mode;
use SqliLab\Scenario;
use SqliLab\ScenarioRunner;

#[CoversClass(ScenarioRunner::class)]
final class ScenarioRunnerFactoryTest extends TestCase
{
    public function testFactoryCreatesRunnerBackedByDatabaseConnection(): void
    {
        $runner = ScenarioRunner::create(Scenario::NUMERIC, Mode::SECURE);
        $response = $runner->execute(
            'SELECT id FROM accounts WHERE id = ?',
            [['1', \PDO::PARAM_INT]]
        );

        self::assertSame(Scenario::NUMERIC, $runner->getScenario());
        self::assertSame(Mode::SECURE, $runner->getMode());
        self::assertTrue($response['success']);
        self::assertSame(1, (int) $response['data'][0]['id']);
    }
}
