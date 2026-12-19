import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, test } from 'node:test';
import { apiRequest, baseUrl } from '../Support/api-client.mjs';

function requestWithMethod(method) {
    const url = new URL(baseUrl);

    return new Promise((resolve, reject) => {
        const request = http.request(
            {
                hostname: url.hostname,
                port: url.port,
                path: '/',
                method,
            },
            resolve,
        );

        request.on('error', reject);
        request.end();
    });
}

describe('runtime exposure', () => {
    test('directory listing is disabled', async () => {
        const response = await fetch(`${baseUrl}/scenarios/`);

        assert.equal(response.status, 403);
    });

    for (const resource of ['/src/Database.php', '/vendor/autoload.php']) {
        test(`does not expose ${resource}`, async () => {
            const response = await fetch(`${baseUrl}${resource}`);

            assert.ok([403, 404].includes(response.status));
            assert.doesNotMatch(await response.text(), /namespace SqliLab|ComposerAutoloaderInit/);
        });
    }

    test('does not disclose PHP or detailed Apache versions', async () => {
        const result = await apiRequest('/scenarios/numeric.php', {
            body: { mode: 'secure', id: '1' },
        });
        const server = result.headers.get('server') ?? '';

        assert.equal(result.headers.get('x-powered-by'), null);
        assert.doesNotMatch(server, /PHP\//i);
        assert.doesNotMatch(server, /Apache\/\d/i);
    });

    test('TRACE is disabled', async () => {
        const response = await requestWithMethod('TRACE');

        assert.ok([405, 501].includes(response.statusCode));
        response.resume();
    });
});
