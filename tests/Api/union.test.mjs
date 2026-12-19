import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertErrorEnvelope, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/union.php';

describe('UNION injection scenario', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`returns seeded transactions in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, sender_id: payloads.union.normal },
            });

            assertSuccessEnvelope(result, 'union', mode);
            assert.ok(result.json.data.length > 0);
            assert.ok(result.json.data.every((row) => Number(row.sender_id) === 1));
        });
    }

    for (const mode of ['insecure', 'secure']) {
        test(`returns an empty result for an absent sender in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, sender_id: payloads.union.absent },
            });

            assertSuccessEnvelope(result, 'union', mode);
            assert.deepEqual(result.json.data, []);
        });
    }

    test('combines unintended rows in insecure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'insecure', sender_id: payloads.union.injection },
        });

        assertSuccessEnvelope(result, 'union', 'insecure');
        assert.equal(result.json.data.length, 7);
        assert.ok(result.json.data.some((row) => row.description === 'admin'));
    });

    test('rejects the same payload in secure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'secure', sender_id: payloads.union.injection },
        });

        assertErrorEnvelope(result, {
            scenario: 'union',
            mode: 'secure',
            code: 'INVALID_INPUT',
        });
    });

    test('reports incompatible UNION column counts in insecure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'insecure', sender_id: payloads.union.incompatible },
        });

        assertErrorEnvelope(result, {
            scenario: 'union',
            mode: 'insecure',
            status: 500,
            code: 'SQL_ERROR',
        });
        assert.equal(result.json.execution.success, false);
        assert.match(result.json.execution.query, /UNION SELECT id, username FROM users/);
    });
});
