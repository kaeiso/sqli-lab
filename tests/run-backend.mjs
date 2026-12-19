import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectName = 'sqli-lab-tests';
const keepContainers = process.argv.includes('--keep');
let dockerTouched = false;
const composeArgs = ['compose', '--project-name', projectName, '--file', 'compose.yaml', '--file', 'compose.test.yaml'];

function run(command, args, options = {}) {
    const result = spawnSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio: 'inherit',
        ...options,
    });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        throw new Error(`${command} ${args.join(' ')} exited with ${result.status}`);
    }
}

function testFiles(directory) {
    return readdirSync(path.join(root, directory), { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.test.mjs'))
        .map((entry) => path.join(directory, entry.name));
}

function docker(...args) {
    run('docker', [...composeArgs, ...args]);
}

try {
    if (!existsSync(path.join(root, 'vendor/bin/phpunit'))) {
        throw new Error('PHPUnit is missing. Run `composer update phpunit/phpunit --with-all-dependencies` first.');
    }

    run('php', ['vendor/bin/phpunit', '--testsuite', 'unit']);

    dockerTouched = true;
    docker('down', '--volumes', '--remove-orphans');
    docker('up', '--detach', '--build', '--wait');

    run('php', ['vendor/bin/phpunit', '--testsuite', 'integration'], {
            env: {
                ...process.env,
                DB_HOST: '127.0.0.1',
                DB_PORT: '3307',
                AUTH_DB_HOST: '127.0.0.1',
                AUTH_DB_PORT: '3308',
            },
    });
    run(
        process.execPath,
        [
            '--test',
            '--test-concurrency=1',
            ...testFiles('tests/Api'),
            ...testFiles('tests/Security'),
            ...testFiles('tests/Infrastructure'),
        ],
        {
            env: {
                ...process.env,
                SQLI_LAB_BASE_URL: 'http://127.0.0.1:8888',
            },
        },
    );
    run(process.execPath, ['--test', '--test-concurrency=1', ...testFiles('tests/Authorization')], {
        env: {
            ...process.env,
            SQLI_LAB_BASE_URL: 'http://127.0.0.1:8888',
        },
    });
    run(process.execPath, ['--test', '--test-concurrency=1', ...testFiles('tests/Frontend')], {
        env: {
            ...process.env,
            SQLI_LAB_URL: 'http://127.0.0.1:8888',
        },
    });
} finally {
    if (dockerTouched && !keepContainers) {
        try {
            docker('down', '--volumes', '--remove-orphans');
        } catch (error) {
            console.error(`Unable to clean the isolated test stack: ${error.message}`);
        }
    }
}
