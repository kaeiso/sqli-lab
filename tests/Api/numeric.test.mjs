import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertErrorEnvelope, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/numeric.php';

describe('numeric injection scenario', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`returns one account for a valid identifier in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, id: payloads.numeric.normal },
            });

            assertSuccessEnvelope(result, 'numeric', mode);
            assert.equal(result.json.data.length, 1);
            assert.equal(Number(result.json.data[0].id), 1);
        });
    }

    test('returns all accounts when the insecure numeric condition is altered', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'insecure', id: payloads.numeric.injection },
        });

        assertSuccessEnvelope(result, 'numeric', 'insecure');
        assert.equal(result.json.data.length, 12);
    });

    for (const mode of ['insecure', 'secure']) {
        test(`returns 404 when the account does not exist in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, id: '999999' },
            });

            assertSuccessEnvelope(result, 'numeric', mode, 404);
            assert.deepEqual(result.json.data, []);
        });
    }

    test('rejects the same payload in secure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'secure', id: payloads.numeric.injection },
        });

        assertErrorEnvelope(result, {
            scenario: 'numeric',
            mode: 'secure',
            code: 'INVALID_INPUT',
        });
    });

    for (const id of ['0', '-1', '1.5', 'abc']) {
        test(`rejects invalid secure identifier ${id}`, async () => {
            const result = await apiRequest(path, {
                body: { mode: 'secure', id },
            });

            assertErrorEnvelope(result, {
                scenario: 'numeric',
                mode: 'secure',
                code: 'INVALID_INPUT',
            });
        });
    }
});
