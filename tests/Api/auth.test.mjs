import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/auth.php';

describe('authentication scenario', () => {
    test('authenticates a valid user in insecure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'insecure', ...payloads.auth.normal },
        });

        assertSuccessEnvelope(result, 'auth', 'insecure');
        assert.equal(result.json.data.authenticated, true);
        assert.equal(result.json.data.user.username, 'admin');
        assert.equal(result.json.data.user.password, payloads.auth.normal.password);
        assert.equal(result.json.sql_result.length, 1);
    });

    test('authenticates a valid user in secure mode and returns the hash for the lab trace', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'secure', ...payloads.auth.normal },
        });

        assertSuccessEnvelope(result, 'auth', 'secure');
        assert.equal(result.json.data.authenticated, true);
        assert.equal(result.json.data.user.username, 'admin');
        assert.match(result.json.data.user.password_hash, /^\$argon2id\$/);
        assert.equal(result.json.sql_result.length, 1);
    });

    test('rejects an invalid password in both modes', async () => {
        for (const mode of ['insecure', 'secure']) {
            const result = await apiRequest(path, {
                body: {
                    mode,
                    username: payloads.auth.normal.username,
                    password: 'invalid',
                },
            });

            assertSuccessEnvelope(result, 'auth', mode, 401);
            assert.equal(result.json.data.authenticated, false);
            assert.equal(result.json.data.user, null);
            assert.equal(result.json.sql_result, null);
        }
    });

    test('demonstrates bypass only in insecure mode', async () => {
        const insecure = await apiRequest(path, {
            body: { mode: 'insecure', ...payloads.auth.injection },
        });
        const secure = await apiRequest(path, {
            body: { mode: 'secure', ...payloads.auth.injection },
        });

        assertSuccessEnvelope(insecure, 'auth', 'insecure');
        assert.equal(insecure.json.data.authenticated, true);
        assert.notEqual(insecure.json.data.user, null);

        assertSuccessEnvelope(secure, 'auth', 'secure', 401);
        assert.equal(secure.json.data.authenticated, false);
        assert.equal(secure.json.data.user, null);
        assert.equal(secure.json.sql_result, null);
    });
});
