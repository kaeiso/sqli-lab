<?php

declare(strict_types=1);

namespace SqliLab\Tests\Unit;

use InvalidArgumentException;
use JsonException;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use SqliLab\Mode;
use SqliLab\Request;

#[CoversClass(Request::class)]
final class RequestTest extends TestCase
{
    public function testInjectedMethodIsReturned(): void
    {
        self::assertSame('POST', (new Request('POST'))->getMethod());
    }

    public function testMethodFallsBackToServerValue(): void
    {
        $previous = $_SERVER['REQUEST_METHOD'] ?? null;
        $_SERVER['REQUEST_METHOD'] = 'PATCH';

        try {
            self::assertSame('PATCH', (new Request())->getMethod());
        } finally {
            if ($previous === null) {
                unset($_SERVER['REQUEST_METHOD']);
            } else {
                $_SERVER['REQUEST_METHOD'] = $previous;
            }
        }
    }

    public function testMissingServerMethodReturnsEmptyString(): void
    {
        $previous = $_SERVER['REQUEST_METHOD'] ?? null;
        unset($_SERVER['REQUEST_METHOD']);

        try {
            self::assertSame('', (new Request())->getMethod());
        } finally {
            if ($previous !== null) {
                $_SERVER['REQUEST_METHOD'] = $previous;
            }
        }
    }

    public function testValidJsonCanBeRead(): void
    {
        $request = new Request('POST', '{"mode":"secure","id":"1"}');
        $request->parseJson();

        self::assertSame(Mode::SECURE, $request->getMode());
        self::assertSame('1', $request->getString('id'));
    }

    public function testEmptyBodyIsRejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Empty request body');

        (new Request('POST', ''))->parseJson();
    }

    public function testMalformedJsonIsRejected(): void
    {
        $this->expectException(JsonException::class);

        (new Request('POST', '{'))->parseJson();
    }

    public function testJsonScalarIsRejected(): void
    {
        $request = new Request('POST', '"secure"');

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Invalid JSON body');

        $request->parseJson();
    }

    public function testUnknownModeIsRejected(): void
    {
        $request = new Request('POST', '{"mode":"unknown"}');
        $request->parseJson();

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Invalid execution mode');

        $request->getMode();
    }

    public function testMissingStringIsRejected(): void
    {
        $request = new Request('POST', '{"mode":"secure"}');
        $request->parseJson();

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Invalid or missing parameter: username');

        $request->getString('username');
    }

    public function testEmptyStringIsRejected(): void
    {
        $request = new Request('POST', '{"username":""}');
        $request->parseJson();

        $this->expectException(InvalidArgumentException::class);

        $request->getString('username');
    }

    public function testNonStringValueIsRejected(): void
    {
        $request = new Request('POST', '{"id":1}');
        $request->parseJson();

        $this->expectException(InvalidArgumentException::class);

        $request->getString('id');
    }

    public function testStringZeroIsAccepted(): void
    {
        $request = new Request('POST', '{"id":"0"}');
        $request->parseJson();

        self::assertSame('0', $request->getString('id'));
    }
}
