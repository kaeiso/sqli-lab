import assert from 'node:assert/strict';

export const baseUrl = process.env.SQLI_LAB_BASE_URL ?? 'http://127.0.0.1:8888';

export async function apiRequest(path, options = {}) {
    const method = options.method ?? 'POST';
    const headers = new Headers(options.headers ?? {});
    let body = options.body;

    if (body !== undefined && typeof body !== 'string') {
        headers.set('content-type', 'application/json');
        body = JSON.stringify(body);
    }

    const startedAt = performance.now();
    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body,
    });
    const durationMs = performance.now() - startedAt;
    const text = await response.text();
    let json = null;

    if (text !== '') {
        try {
            json = JSON.parse(text);
        } catch (error) {
            throw new Error(`Expected JSON from ${path}, received: ${text}`, {
                cause: error,
            });
        }
    }

    return {
        response,
        status: response.status,
        headers: response.headers,
        text,
        json,
        durationMs,
    };
}

export function assertSuccessEnvelope(result, scenario, mode, status = 200) {
    assert.equal(result.status, status);
    assert.match(result.headers.get('content-type') ?? '', /^application\/json\b/);
    assert.equal(result.json.success, true);
    assert.equal(result.json.scenario, scenario);
    assert.equal(result.json.mode, mode);
    assert.equal(result.json.error, null);
    assert.equal(typeof result.json.execution.query, 'string');
    assert.ok(Array.isArray(result.json.execution.parameters));
    assert.equal(typeof result.json.execution.duration_ms, 'number');
    assert.ok(result.json.execution.duration_ms >= 0);
    assert.equal(result.json.transport.status, status);
    assert.equal(result.json.transport.success, status < 400);
    assert.equal(result.json.execution.success, true);
    assert.equal(typeof result.json.outcome.success, 'boolean');
    assert.equal(typeof result.json.outcome.code, 'string');
}

export function assertErrorEnvelope(result, { scenario, mode = null, status = 400, code }) {
    assert.equal(result.status, status);
    assert.match(result.headers.get('content-type') ?? '', /^application\/json\b/);
    assert.equal(result.json.success, false);
    assert.equal(result.json.scenario, scenario);
    assert.equal(result.json.mode, mode);
    assert.equal(result.json.data, null);
    assert.equal(result.json.error.code, code);
    assert.equal(typeof result.json.error.message, 'string');
    assert.equal(result.json.transport.status, status);
    assert.equal(result.json.transport.success, false);
    assert.equal(result.json.outcome.success, false);
    assert.equal(result.json.outcome.code, code);
}

export function median(values) {
    const sorted = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);

    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}
