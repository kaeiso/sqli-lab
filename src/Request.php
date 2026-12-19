<?php

declare(strict_types=1);

namespace SqliLab;

use InvalidArgumentException;

class Request
{
    /** @var array<string, mixed> */
    private array $data = [];

    public function __construct(
        private ?string $method = null,
        private ?string $body = null
    ) {
    }

    public function getMethod(): string
    {
        return $this->method ?? ($_SERVER['REQUEST_METHOD'] ?? '');
    }

    public function parseJson(): void
    {
        $body = $this->body ?? file_get_contents('php://input');

        if ($body === false || $body === '') {
            throw new InvalidArgumentException('Empty request body');
        }

        $data = json_decode($body, true, 512, JSON_THROW_ON_ERROR);

        if (!is_array($data)) {
            throw new InvalidArgumentException('Invalid JSON body');
        }

        $this->data = $data;
    }

    public function getMode(): Mode
    {
        $mode = Mode::tryFrom($this->getString('mode'));

        if ($mode === null) {
            throw new InvalidArgumentException('Invalid execution mode');
        }

        return $mode;
    }

    public function getString(string $key): string
    {
        $value = $this->data[$key] ?? null;

        if (!is_string($value) || $value === '') {
            throw new InvalidArgumentException("Invalid or missing parameter: $key");
        }

        return $value;
    }
}
