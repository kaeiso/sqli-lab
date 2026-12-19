import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { apiRequest, assertErrorEnvelope } from '../Support/api-client.mjs';

const scenarios = [
    {
        name: 'auth',
        path: '/scenarios/auth.php',
        valid: { mode: 'secure', username: 'admin', password: 'Admin@123!' },
    },
    {
        name: 'numeric',
        path: '/scenarios/numeric.php',
        valid: { mode: 'secure', id: '1' },
    },
    {
        name: 'union',
        path: '/scenarios/union.php',
        valid: { mode: 'secure', sender_id: '1' },
    },
    {
        name: 'errors',
        path: '/scenarios/errors.php',
        valid: { mode: 'secure', account_number: 'LAB100002000135' },
    },
    {
        name: 'blind_bool',
        path: '/scenarios/blind_boolean.php',
        valid: { mode: 'secure', sender_id: '1', receiver_id: '3' },
    },
    {
        name: 'blind_time',
        path: '/scenarios/blind_time.php',
        valid: { mode: 'secure', email: 'admin@example.com' },
    },
    {
        name: 'order_by',
        path: '/scenarios/order_by.php',
        valid: { mode: 'secure', sort: 'id', direction: 'ASC' },
    },
];

for (const scenario of scenarios) {
    describe(`${scenario.name} HTTP contract`, () => {
        test('rejects methods other than POST', async () => {
            const result = await apiRequest(scenario.path, { method: 'GET' });

            assertErrorEnvelope(result, {
                scenario: scenario.name,
                status: 405,
                code: 'METHOD_NOT_ALLOWED',
            });
            assert.equal(result.headers.get('allow'), 'POST');
        });

        test('rejects an empty request body', async () => {
            const result = await apiRequest(scenario.path, {
                body: '',
                headers: { 'content-type': 'application/json' },
            });

            assertErrorEnvelope(result, {
                scenario: scenario.name,
                code: 'INVALID_INPUT',
            });
        });

        test('rejects malformed JSON', async () => {
            const result = await apiRequest(scenario.path, {
                body: '{',
                headers: { 'content-type': 'application/json' },
            });

            assertErrorEnvelope(result, {
                scenario: scenario.name,
                code: 'INVALID_JSON',
            });
        });

        test('rejects a JSON scalar', async () => {
            const result = await apiRequest(scenario.path, { body: '"secure"' });

            assertErrorEnvelope(result, {
                scenario: scenario.name,
                code: 'INVALID_INPUT',
            });
        });

        test('rejects an unknown execution mode', async () => {
            const result = await apiRequest(scenario.path, {
                body: { ...scenario.valid, mode: 'unknown' },
            });

            assertErrorEnvelope(result, {
                scenario: scenario.name,
                code: 'INVALID_INPUT',
            });
        });

        const fields = Object.keys(scenario.valid).filter((key) => key !== 'mode');

        for (const field of fields) {
            test(`rejects a missing ${field} parameter`, async () => {
                const body = { ...scenario.valid };
                delete body[field];
                const result = await apiRequest(scenario.path, { body });

                assertErrorEnvelope(result, {
                    scenario: scenario.name,
                    mode: 'secure',
                    code: 'INVALID_INPUT',
                });
                assert.match(result.json.error.message, new RegExp(field));
            });

            test(`rejects a non-string ${field} parameter`, async () => {
                const result = await apiRequest(scenario.path, {
                    body: { ...scenario.valid, [field]: 1 },
                });

                assertErrorEnvelope(result, {
                    scenario: scenario.name,
                    mode: 'secure',
                    code: 'INVALID_INPUT',
                });
            });
        }
    });
}
