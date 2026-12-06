<?php

declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use Dotenv\Dotenv;
use Dotenv\Repository\RepositoryBuilder;

class Database
{
    private static ?PDO $connection = null;

    private function __construct() { }

    public static function getConnection(): PDO
    {
        if (self::$connection !== null) {
            return self::$connection;
        }

        $repository = RepositoryBuilder::createWithDefaultAdapters()
            ->immutable()
            ->make();

        $dotenv = Dotenv::create($repository, dirname(__DIR__));
        $dotenv->safeLoad();

        $dotenv->required([
            'DB_HOST',
            'DB_PORT',
            'DB_NAME',
            'DB_USER',
            'DB_PASSWORD'
        ])->notEmpty();

        $dotenv->required('DB_PORT')->isInteger();

        $host = $repository->get('DB_HOST');
        $port = $repository->get('DB_PORT');
        $dbname = $repository->get('DB_NAME');
        $username = $repository->get('DB_USER');
        $password = $repository->get('DB_PASSWORD');

        $dsn = "mysql:host=$host;port=$port;dbname=$dbname;charset=utf8mb4";

        self::$connection = new PDO(
            $dsn,
            $username,
            $password,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false
            ]
        );

        return self::$connection;
    }
}
