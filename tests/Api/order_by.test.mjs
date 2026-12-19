import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertErrorEnvelope, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/order_by.php';

describe('ORDER BY injection scenario', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`sorts seeded accounts in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, ...payloads.orderBy.normal },
            });

            assertSuccessEnvelope(result, 'order_by', mode);
            assert.equal(result.json.data.length, 12);
            assert.deepEqual(
                result.json.data.map((row) => Number(row.id)),
                Array.from({ length: 12 }, (_, index) => index + 1),
            );
        });
    }

    test('accepts an SQL expression only in insecure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'insecure', ...payloads.orderBy.injection },
        });

        assertSuccessEnvelope(result, 'order_by', 'insecure');
        assert.equal(result.json.data.length, 12);
        assert.match(result.json.execution.query, /IF\s*\(/i);
    });

    test('rejects the same sort expression in secure mode', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'secure', ...payloads.orderBy.injection },
        });

        assertErrorEnvelope(result, {
            scenario: 'order_by',
            mode: 'secure',
            code: 'INVALID_INPUT',
        });
    });

    for (const sort of ['id', 'user_id', 'account_number', 'type', 'created_at']) {
        test(`accepts secure allow-listed sort field ${sort}`, async () => {
            const result = await apiRequest(path, {
                body: { mode: 'secure', sort, direction: 'ASC' },
            });

            assertSuccessEnvelope(result, 'order_by', 'secure');
            assert.equal(result.json.data.length, 12);
        });
    }

    test('normalizes a lower-case secure direction', async () => {
        const result = await apiRequest(path, {
            body: { mode: 'secure', sort: 'id', direction: 'desc' },
        });

        assertSuccessEnvelope(result, 'order_by', 'secure');
        assert.equal(Number(result.json.data[0].id), 12);
    });

    for (const direction of ['SIDEWAYS', 'ASC NULLS FIRST', 'ASC; SELECT 1']) {
        test(`rejects invalid secure direction ${direction}`, async () => {
            const result = await apiRequest(path, {
                body: { mode: 'secure', sort: 'id', direction },
            });

            assertErrorEnvelope(result, {
                scenario: 'order_by',
                mode: 'secure',
                code: 'INVALID_INPUT',
            });
        });
    }
});
