import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function read(relativePath) {
    return readFile(path.join(root, relativePath), 'utf8');
}

describe('container configuration', () => {
    test('Docker Compose configuration is valid', () => {
        const result = spawnSync(
            'docker',
            ['compose', '-f', 'compose.yaml', '-f', 'compose.test.yaml', 'config', '--quiet'],
            { cwd: root, encoding: 'utf8' },
        );

        assert.equal(result.status, 0, `docker compose config failed:\n${result.stderr || result.stdout}`);
    });

    test('application and test database ports bind only to loopback', async () => {
        const compose = await read('compose.yaml');
        const testCompose = await read('compose.test.yaml');

        assert.match(compose, /127\.0\.0\.1:8080:80/);
        assert.match(testCompose, /ports: !override\s*\n\s*- "127\.0\.0\.1:8888:80"/);
        assert.doesNotMatch(compose, /127\.0\.0\.1:8000:80/);
        assert.doesNotMatch(compose, /(?:^|\n)\s+-\s*["']?8080:80/m);
        assert.match(testCompose, /127\.0\.0\.1:3307:3306/);
        assert.match(testCompose, /127\.0\.0\.1:3308:3306/);
    });

    test('the test stack publishes only 8888 while the main stack keeps 8080', () => {
        for (const [files, port] of [
            [['compose.yaml'], '8080'],
            [['compose.yaml', 'compose.test.yaml'], '8888'],
        ]) {
            const args = files.flatMap((file) => ['-f', file]);
            const result = spawnSync('docker', ['compose', ...args, 'config', '--format', 'json'], {
                cwd: root,
                encoding: 'utf8',
            });
            assert.equal(result.status, 0, result.stderr);
            const config = JSON.parse(result.stdout);
            assert.deepEqual(
                config.services.gateway.ports.map((entry) => entry.published),
                [port],
            );
        }
    });

    test('the application network is internal while the host-driven test stack exposes loopback ports', async () => {
        const compose = await read('compose.yaml');
        const testCompose = await read('compose.test.yaml');

        assert.match(compose, /lab_network:\s*\n\s*driver: bridge\s*\n\s*internal: true/);
        assert.match(compose, /access_network:\s*\n\s*driver: bridge/);
        assert.match(
            compose,
            /gateway:[\s\S]*?ports:\s*\n\s*- "127\.0\.0\.1:8080:80"[\s\S]*?networks:\s*\n\s*- lab_network\s*\n\s*- access_network/,
        );
        assert.match(compose, / {2}app:[\s\S]*?networks:\s*\n\s*- lab_network\s*\n\s* {2}db-8:/);
        assert.match(compose, /gateway\.conf:\/etc\/nginx\/conf\.d\/default\.conf:ro/);
        assert.match(testCompose, /lab_network:\s*\n\s*internal: false/);
    });

    test('the local gateway forwards requests to the PHP app', async () => {
        const gateway = await read('config/gateway.conf');

        assert.match(gateway, /proxy_pass http:\/\/app:80;/);
        assert.match(gateway, /server_tokens off;/);
    });

    test('database initialization files are mounted read-only', async () => {
        const compose = await read('compose.yaml');

        assert.match(compose, /schema-17\.sql:[^\r\n]+:ro/);
        assert.match(compose, /seed-17\.sql:[^\r\n]+:ro/);
        assert.match(compose, /schema-8\.sql:[^\r\n]+:ro/);
        assert.match(compose, /seed-8\.sql:[^\r\n]+:ro/);
        assert.match(compose, /DB_HOST:\s*db-17/);
        assert.match(compose, /AUTH_DB_HOST:\s*db-8/);
        assert.match(compose, /condition:\s*service_healthy/);
    });

    test('Dockerfile preserves dependency cache and optimized production autoloading', async () => {
        const dockerfile = await read('Dockerfile');
        const composerCopy = dockerfile.indexOf('COPY composer.json composer.lock ./');
        const composerInstall = dockerfile.indexOf('RUN composer install');
        const sourceCopy = dockerfile.indexOf('COPY src/ /opt/sqli-lab/src/');
        const autoloadDump = dockerfile.indexOf('RUN composer dump-autoload');

        assert.ok(composerCopy >= 0);
        assert.ok(composerInstall > composerCopy);
        assert.ok(sourceCopy > composerInstall);
        assert.ok(autoloadDump > sourceCopy);
        assert.match(dockerfile, /composer install[\s\S]*--no-dev[\s\S]*--no-autoloader/);
        assert.match(dockerfile, /composer dump-autoload[\s\S]*--optimize/);
        assert.match(dockerfile, /apache2ctl configtest/);
    });
});

describe('Apache and PHP hardening configuration', () => {
    test('Apache exposes only the public directory', async () => {
        const apache = await read('config/apache.conf');

        assert.match(apache, /DocumentRoot\s+\/opt\/sqli-lab\/public/);
        assert.match(apache, /Options\s+-Indexes\s+-FollowSymLinks/);
        assert.match(apache, /<Directory \/opt\/sqli-lab\/src>[\s\S]*Require all denied/);
        assert.match(apache, /<Directory \/opt\/sqli-lab\/vendor>[\s\S]*Require all denied/);
        assert.match(apache, /ServerTokens\s+Prod/);
        assert.match(apache, /ServerSignature\s+Off/);
        assert.match(apache, /TraceEnable\s+Off/);
    });

    test('PHP hides errors and unnecessary runtime capabilities', async () => {
        const php = await read('config/php.ini');

        assert.match(php, /^expose_php\s*=\s*Off$/m);
        assert.match(php, /^display_errors\s*=\s*Off$/m);
        assert.match(php, /^display_startup_errors\s*=\s*Off$/m);
        assert.match(php, /^log_errors\s*=\s*On$/m);
        assert.match(php, /^file_uploads\s*=\s*Off$/m);
        assert.match(php, /^allow_url_include\s*=\s*Off$/m);
        assert.match(php, /^enable_dl\s*=\s*Off$/m);
    });
});
