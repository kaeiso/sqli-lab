import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertErrorEnvelope, assertSuccessEnvelope } from '../Support/api-client.mjs';

const path = '/scenarios/blind_boolean.php';

describe('blind boolean injection scenario', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`returns the expected relation in ${mode} mode`, async () => {
            const result = await apiRequest(path, {
                body: { mode, ...payloads.blindBoolean.normal },
            });

            assertSuccessEnvelope(result, 'blind_bool', mode);
            assert.equal(result.json.data.exists, true);
        });
    }

    test('reveals the tested condition in insecure mode', async () => {
        const trueResult = await apiRequest(path, {
            body: {
                mode: 'insecure',
                sender_id: payloads.blindBoolean.trueCondition,
                receiver_id: payloads.blindBoolean.normal.receiver_id,
            },
        });
        const falseResult = await apiRequest(path, {
            body: {
                mode: 'insecure',
                sender_id: payloads.blindBoolean.falseCondition,
                receiver_id: payloads.blindBoolean.normal.receiver_id,
            },
        });

        assertSuccessEnvelope(trueResult, 'blind_bool', 'insecure');
        assertSuccessEnvelope(falseResult, 'blind_bool', 'insecure');
        assert.equal(trueResult.json.data.exists, true);
        assert.equal(falseResult.json.data.exists, false);
    });

    for (const senderId of [
        payloads.blindBoolean.trueCondition,
        payloads.blindBoolean.falseCondition,
        '0',
        '-1',
        'abc',
    ]) {
        test(`rejects invalid secure sender identifier ${senderId}`, async () => {
            const result = await apiRequest(path, {
                body: {
                    mode: 'secure',
                    sender_id: senderId,
                    receiver_id: payloads.blindBoolean.normal.receiver_id,
                },
            });

            assertErrorEnvelope(result, {
                scenario: 'blind_bool',
                mode: 'secure',
                code: 'INVALID_INPUT',
            });
        });
    }

    test('rejects an invalid secure receiver identifier', async () => {
        const result = await apiRequest(path, {
            body: {
                mode: 'secure',
                sender_id: payloads.blindBoolean.normal.sender_id,
                receiver_id: '1 OR 1=1',
            },
        });

        assertErrorEnvelope(result, {
            scenario: 'blind_bool',
            mode: 'secure',
            code: 'INVALID_INPUT',
        });
    });
});
