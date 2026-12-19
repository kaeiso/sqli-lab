<?php

declare(strict_types=1);

namespace SqliLab;

use Dotenv\Dotenv;
use Dotenv\Repository\RepositoryBuilder;
use PDO;

class Database
{
    private static ?PDO $connection = null;
    private static ?PDO $authorizationConnection = null;

    private function __construct()
    {
    }

    public static function getConnection(): PDO
    {
        if (self::$connection !== null) {
            return self::$connection;
        }

        self::$connection = self::connect('DB');

        return self::$connection;
    }

    public static function getAuthorizationConnection(): PDO
    {
        if (self::$authorizationConnection !== null) {
            return self::$authorizationConnection;
        }

        self::$authorizationConnection = self::connect('AUTH_DB');

        return self::$authorizationConnection;
    }

    private static function connect(string $prefix): PDO
    {
        $repository = RepositoryBuilder::createWithDefaultAdapters()
            ->immutable()
            ->make();

        $dotenv = Dotenv::create($repository, dirname(__DIR__));
        $dotenv->safeLoad();

        $keys = [
            $prefix . '_HOST',
            $prefix . '_PORT',
            'DB_NAME',
            'DB_USER',
            'DB_PASSWORD',
        ];

        $dotenv->required($keys)->notEmpty();
        $dotenv->required($prefix . '_PORT')->isInteger();

        $host = $repository->get($prefix . '_HOST');
        $port = $repository->get($prefix . '_PORT');
        $dbname = $repository->get($prefix . '_NAME') ?? $repository->get('DB_NAME');
        $username = $repository->get($prefix . '_USER') ?? $repository->get('DB_USER');
        $password = $repository->get($prefix . '_PASSWORD') ?? $repository->get('DB_PASSWORD');

        if ($dbname === null || $username === null || $password === null) {
            throw new \RuntimeException("Incomplete database configuration for $prefix");
        }

        $dsn = "mysql:host=$host;port=$port;dbname=$dbname;charset=utf8mb4";

        return new PDO(
            $dsn,
            $username,
            $password,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false
            ]
        );
    }
}
