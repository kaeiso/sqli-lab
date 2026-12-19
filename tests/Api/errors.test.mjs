import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/errors.php';

describe('error disclosure scenario', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`returns the expected account in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, account_number: payloads.errors.normal },
            });

            assertSuccessEnvelope(result, 'errors', mode);
            assert.equal(result.json.data.length, 1);
            assert.equal(result.json.data[0].account_number, payloads.errors.normal);
        });
    }

    test('exposes database details only in insecure mode', async () => {
        const insecure = await apiRequest(path, {
            body: { mode: 'insecure', account_number: payloads.errors.injection },
        });
        const secure = await apiRequest(path, {
            body: { mode: 'secure', account_number: payloads.errors.injection },
        });

        assert.equal(insecure.status, 500);
        assert.equal(insecure.json.success, false);
        assert.equal(insecure.json.error.code, 'SQL_ERROR');
        assert.notEqual(insecure.json.error.message, 'SQL execution failed');
        assert.match(insecure.json.error.message, /SQL|syntax|statement/i);

        assertSuccessEnvelope(secure, 'errors', 'secure');
        assert.deepEqual(secure.json.data, []);
    });
});
