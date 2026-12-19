import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import payloads from '../fixtures/payloads.json' with { type: 'json' };
import { apiRequest, assertSuccessEnvelope, median } from '../Support/api-client.mjs';

const path = '/scenarios/blind_time.php';

async function sample(mode, email, count = 3) {
    const durations = [];

    for (let index = 0; index < count; index += 1) {
        const result = await apiRequest(path, { body: { mode, email } });
        assertSuccessEnvelope(result, 'blind_time', mode);
        assert.equal(result.json.data.request_received, true);
        durations.push(result.durationMs);
    }

    return durations;
}

describe('blind time injection scenario', () => {
    test('normal requests work in both modes', async () => {
        for (const mode of ['insecure', 'secure']) {
            const result = await apiRequest(path, {
                body: { mode, email: payloads.blindTime.normal },
            });

            assertSuccessEnvelope(result, 'blind_time', mode);
            assert.equal(result.json.data.request_received, true);
        }
    });

    test('creates a repeatable delay only for a true insecure condition', async () => {
        const trueDurations = await sample('insecure', payloads.blindTime.trueCondition);
        const falseDurations = await sample('insecure', payloads.blindTime.falseCondition);
        const trueMedian = median(trueDurations);
        const falseMedian = median(falseDurations);

        assert.ok(trueMedian >= 800, `expected a delayed median, received ${trueMedian.toFixed(1)} ms`);
        assert.ok(
            trueMedian - falseMedian >= 700,
            `expected a clear timing gap, received ${(trueMedian - falseMedian).toFixed(1)} ms`,
        );
    });

    test('treats the timing payload as data in secure mode', async () => {
        const trueDurations = await sample('secure', payloads.blindTime.trueCondition, 2);
        const falseDurations = await sample('secure', payloads.blindTime.falseCondition, 2);

        assert.ok(
            Math.abs(median(trueDurations) - median(falseDurations)) < 700,
            'secure requests must not reproduce the injected delay',
        );
    });
});
