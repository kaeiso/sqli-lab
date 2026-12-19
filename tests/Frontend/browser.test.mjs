import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const baseUrl = process.env.SQLI_LAB_URL ?? 'http://127.0.0.1:8888';

function browserPath() {
    const candidates = [
        process.env.SQLI_LAB_BROWSER_PATH,
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/usr/bin/google-chrome',
    ].filter(Boolean);

    return candidates.find((candidate) => existsSync(candidate));
}

class CdpClient {
    constructor(socket) {
        this.socket = socket;
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Map();

        socket.addEventListener('message', (event) => {
            const message = JSON.parse(String(event.data));
            if (message.id !== undefined) {
                const request = this.pending.get(message.id);
                if (!request) return;
                this.pending.delete(message.id);
                if (message.error) request.reject(new Error(message.error.message));
                else request.resolve(message.result);
                return;
            }

            const callbacks = this.listeners.get(message.method) ?? [];
            callbacks.forEach((callback) => callback(message.params));
        });
    }

    static async connect(url) {
        const socket = new WebSocket(url);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', reject, { once: true });
        });
        return new CdpClient(socket);
    }

    send(method, params = {}) {
        const id = this.nextId;
        this.nextId += 1;
        this.socket.send(JSON.stringify({ id, method, params }));
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
        });
    }

    waitFor(method) {
        return new Promise((resolve) => {
            const callback = (params) => {
                const callbacks = this.listeners.get(method) ?? [];
                this.listeners.set(
                    method,
                    callbacks.filter((item) => item !== callback),
                );
                resolve(params);
            };
            this.listeners.set(method, [...(this.listeners.get(method) ?? []), callback]);
        });
    }
}

async function availablePort() {
    const server = createServer();

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : null;
    await new Promise((resolve) => server.close(resolve));

    if (!port) throw new Error('Unable to reserve a browser debugging port');
    return port;
}

async function launchBrowser(executable, profile) {
    const debuggingPort = await availablePort();
    const processHandle = spawn(
            executable,
            [
                '--headless=new',
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--guest',
                '--disable-gpu',
                '--disable-sync',
                '--no-first-run',
                '--no-default-browser-check',
                `--remote-debugging-port=${debuggingPort}`,
                '--window-size=1440,1000',
                `--user-data-dir=${profile}`,
                'about:blank',
            ],
            { stdio: 'ignore' },
        );

    const endpoint = `http://127.0.0.1:${debuggingPort}/json/version`;
    const startedAt = Date.now();
    let websocketUrl;

    while (Date.now() - startedAt < 30_000) {
        try {
            const version = await fetch(endpoint, { signal: AbortSignal.timeout(500) }).then((response) =>
                response.json(),
            );
            websocketUrl = version.webSocketDebuggerUrl;
            if (websocketUrl) break;
        } catch {
            // The debugging endpoint may need a few attempts before it is ready.
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (!websocketUrl) {
        processHandle.kill();
        const exit = processHandle.exitCode === null ? '' : `; launcher exit code: ${processHandle.exitCode}`;
        throw new Error(`Browser debugging endpoint timeout${exit}`);
    }

    return { processHandle, websocketUrl };
}

async function pageClient(browserClient, browserWebsocketUrl) {
    const endpoint = new URL(browserWebsocketUrl);
    let targets = await fetch(`http://${endpoint.host}/json/list`).then((response) => response.json());
    let target = targets.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);

    if (!target) {
        const { targetId } = await browserClient.send('Target.createTarget', { url: 'about:blank' });
        targets = await fetch(`http://${endpoint.host}/json/list`).then((response) => response.json());
        target = targets.find((item) => item.id === targetId);
    }

    assert.ok(target?.webSocketDebuggerUrl, 'The browser page target must expose a debugging URL');
    return CdpClient.connect(target.webSocketDebuggerUrl);
}

async function evaluate(client, expression) {
    const result = await client.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
    });

    if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? 'Browser evaluation failed');
    }

    return result.result.value;
}

async function captureScreenshot(client, filename) {
    const directory = process.env.SQLI_LAB_SCREENSHOT_DIR;
    if (!directory) return;

    mkdirSync(directory, { recursive: true });
    const { data } = await client.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
    });
    writeFileSync(path.join(directory, filename), data, 'base64');
}

async function waitUntil(client, expression, timeout = 10_000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        if (await evaluate(client, expression)) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out while waiting for: ${expression}`);
}

const executable = browserPath();

test(
    'all seven SQL scenarios keep their complete desktop, mobile and execution workflow',
    { skip: !executable, timeout: 90_000 },
    async (context) => {
        try {
            const response = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(2000) });
            if (!response.ok) {
                context.skip(`Interface unavailable at ${baseUrl}`);
                return;
            }
        } catch {
            context.skip(`Interface unavailable at ${baseUrl}`);
            return;
        }

        const profileRoot = process.env.SQLI_LAB_BROWSER_PROFILE_ROOT ?? tmpdir();
        mkdirSync(profileRoot, { recursive: true });
        const profile = mkdtempSync(path.join(profileRoot, 'sqli-lab-browser-'));
        const { processHandle, websocketUrl } = await launchBrowser(executable, profile);
        const browser = await CdpClient.connect(websocketUrl);

        try {
            const page = await pageClient(browser, websocketUrl);
            await page.send('Page.enable');
            await page.send('Runtime.enable');
            const loaded = page.waitFor('Page.loadEventFired');
            await page.send('Page.navigate', { url: `${baseUrl}/#auth` });
            await loaded;
            await waitUntil(page, "document.querySelector('#lesson:not([hidden])')");

            const backendAvailable = await evaluate(
                page,
                `(() => {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 1500);
                    return fetch('/scenarios/numeric.php', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mode: 'secure', id: '1' }),
                        signal: controller.signal,
                    }).then((response) => response.status !== 500)
                        .catch(() => false)
                        .finally(() => clearTimeout(timer));
                })()`,
            );
            const scenarioIds = ['auth', 'numeric', 'union', 'errors', 'blind-bool', 'blind-time', 'order-by'];

            for (const scenarioId of scenarioIds) {
                await evaluate(page, `window.location.hash = ${JSON.stringify(scenarioId)}`);
                await waitUntil(
                    page,
                    `document.querySelector('#lesson:not([hidden])') && document.querySelector('.scenario-link[aria-current="page"]')?.getAttribute('href') === '#${scenarioId}'`,
                );

                const desktop = await evaluate(
                    page,
                    `(() => {
                    const form = document.querySelector('#scenario-form');
                    const preset = document.querySelector('#scenario-preset');
                    const inputs = [...form.querySelectorAll('input, select')].filter((field) => field.id !== 'scenario-preset');
                    inputs.forEach((field) => { field.value = '__changed__'; });
                    preset.value = preset.options[1].value;
                    preset.dispatchEvent(new Event('change', { bubbles: true }));
                    return {
                        title: document.querySelector('#lesson-title').textContent.trim(),
                        fields: inputs.length,
                        required: inputs.every((field) => field.required),
                        described: inputs.every((field) => field.getAttribute('aria-describedby') === 'form-error'),
                        presetChanged: inputs.some((field) => field.value !== '__changed__'),
                        presetLocked: inputs.every((field) => field.readOnly),
                        panels: ['code', 'input', 'output'].every((name) =>
                            document.querySelector('#lesson-' + name + '-panel')?.getAttribute('role') === 'tabpanel'
                        ),
                        previousOrNext: !document.querySelector('#scenario-pagination').hidden,
                    };
                })()`,
                );
                assert.ok(desktop.title.length > 0, `${scenarioId} must have a title`);
                assert.ok(desktop.fields > 0, `${scenarioId} must have form fields`);
                assert.equal(desktop.required, true, `${scenarioId} fields must be required`);
                assert.equal(desktop.described, true, `${scenarioId} fields must reference their error message`);
                assert.equal(desktop.presetChanged, true, `${scenarioId} preset must update at least one field`);
                assert.equal(desktop.presetLocked, true, `${scenarioId} preset fields must be read-only`);
                assert.equal(desktop.panels, true, `${scenarioId} panels must expose their tab relationship`);
                assert.equal(desktop.previousOrNext, true, `${scenarioId} must expose course navigation`);

                await page.send('Emulation.setDeviceMetricsOverride', {
                    width: 390,
                    height: 844,
                    deviceScaleFactor: 1,
                    mobile: true,
                });
                const mobile = await evaluate(
                    page,
                    `(() => {
                    const inputTab = document.querySelector('[data-mobile-panel="input"]');
                    inputTab.click();
                    return {
                        tabsVisible: getComputedStyle(document.querySelector('.mobile-panel-tabs')).display === 'grid',
                        codeHidden: getComputedStyle(document.querySelector('#lesson-code-panel')).display === 'none',
                        inputVisible: getComputedStyle(document.querySelector('#lesson-input-panel')).display !== 'none',
                        selected: inputTab.getAttribute('aria-selected') === 'true',
                    };
                })()`,
                );
                assert.deepEqual(mobile, {
                    tabsVisible: true,
                    codeHidden: true,
                    inputVisible: true,
                    selected: true,
                });

                await page.send('Emulation.setDeviceMetricsOverride', {
                    width: 1440,
                    height: 1000,
                    deviceScaleFactor: 1,
                    mobile: false,
                });

                if (backendAvailable) {
                    for (const secure of [false, true]) {
                        const checked = await evaluate(
                            page,
                            `document.querySelector('#mode-switch').getAttribute('aria-checked') === 'true'`,
                        );
                        if (checked !== secure) {
                            await evaluate(page, `document.querySelector('#mode-switch').click()`);
                        }
                        await evaluate(page, `document.querySelector('#scenario-form').requestSubmit()`);
                        await waitUntil(page, `!document.querySelector('#output-content').hidden`);

                        const output = await evaluate(
                            page,
                            `(() => {
                            document.querySelector('#json-tab').click();
                            const result = {
                                query: document.querySelector('#output-query').textContent.trim(),
                                status: document.querySelector('#output-status').textContent.trim(),
                                jsonVisible: !document.querySelector('#json-output').hidden,
                                sqlHidden: document.querySelector('#sql-output').hidden,
                                json: document.querySelector('#json-output').textContent.trim(),
                            };
                            document.querySelector('#sql-tab').click();
                            result.sqlVisible = !document.querySelector('#sql-output').hidden;
                            return result;
                        })()`,
                        );
                        assert.ok(output.query.length > 0, `${scenarioId} must display its SQL trace`);
                        assert.ok(output.status.length > 0, `${scenarioId} must display its HTTP status`);
                        assert.equal(output.jsonVisible, true, `${scenarioId} JSON tab must open`);
                        assert.equal(output.sqlHidden, true, `${scenarioId} SQL tab must hide while JSON is open`);
                        assert.ok(output.json.length > 0, `${scenarioId} must display a client response`);
                        assert.equal(output.sqlVisible, true, `${scenarioId} SQL tab must reopen`);
                        if (scenarioId === 'auth' && secure) {
                            assert.match(output.json, /password_hash/);
                        }
                    }

                    if (scenarioId === 'auth') {
                        await evaluate(page, `document.querySelector('#mode-switch').click()`);
                        await evaluate(
                            page,
                            `(() => {
                                const preset = document.querySelector('#scenario-preset');
                                preset.value = '';
                                preset.dispatchEvent(new Event('change', { bubbles: true }));
                                document.querySelector('#field-username').value = "'";
                                document.querySelector('#scenario-form').requestSubmit();
                            })()`,
                        );
                        await waitUntil(page, `document.querySelector('#output-status').textContent.startsWith('500')`);
                        const error = await evaluate(
                            page,
                            `(() => {
                                document.querySelector('#json-tab').click();
                                return JSON.parse(document.querySelector('#json-output pre').textContent).error.code;
                            })()`,
                        );
                        assert.equal(error, 'INTERNAL_SERVER_ERROR');

                        await evaluate(page, `document.querySelector('#mode-switch').click()`);
                        await evaluate(
                            page,
                            `(() => {
                                document.querySelector('#field-username').value = 'admin';
                                document.querySelector('#field-password').value = 'invalid';
                                document.querySelector('#scenario-form').requestSubmit();
                            })()`,
                        );
                        await waitUntil(page, `document.querySelector('#output-status').textContent.startsWith('401')`);
                        const deniedWithoutSqlRow = await evaluate(
                            page,
                            `(() => ({
                                sqlRow: document.querySelectorAll('#sql-output tbody tr').length,
                                sqlMessage: document.querySelector('#sql-output').textContent,
                                jsonError: JSON.parse(document.querySelector('#json-output pre').textContent).error.code,
                            }))()`,
                        );
                        assert.equal(deniedWithoutSqlRow.sqlRow, 0);
                        assert.match(deniedWithoutSqlRow.sqlMessage, /Résultat SQL non affiché/);
                        assert.equal(deniedWithoutSqlRow.jsonError, 'INVALID_CREDENTIALS');
                    }
                }

                const reset = await evaluate(
                    page,
                    `(() => {
                    const first = document.querySelector('#scenario-form input');
                    first.value = 'changed';
                    document.querySelector('#reset-button').click();
                    return {
                        restored: document.querySelector('#scenario-form input').value !== 'changed',
                        outputHidden: document.querySelector('#output-content').hidden,
                    };
                })()`,
                );
                assert.deepEqual(reset, { restored: true, outputHidden: true });
            }

            await evaluate(page, `window.location.hash = 'numeric'`);
            await waitUntil(
                page,
                `document.querySelector('.scenario-link[aria-current="page"]')?.getAttribute('href') === '#numeric'`,
            );
            await evaluate(
                page,
                `(() => {
                    window.__scenarioFetch = window.fetch;
                    window.fetch = (url, options) =>
                        url === '/scenarios/numeric.php'
                            ? new Promise((resolve) => { window.__resolveStaleResponse = resolve; })
                            : window.__scenarioFetch(url, options);
                    document.querySelector('#scenario-form').requestSubmit();
                    document.querySelector('#mode-switch').click();
                    window.__resolveStaleResponse(new Response(JSON.stringify({
                        success: true,
                        scenario: 'numeric',
                        mode: 'insecure',
                        execution: { query: 'SELECT id FROM accounts', parameters: [], duration_ms: 1, success: true },
                        data: [{ id: 1 }],
                        error: null,
                    }), { status: 200 }));
                    window.fetch = window.__scenarioFetch;
                    delete window.__scenarioFetch;
                    delete window.__resolveStaleResponse;
                })()`,
            );
            const staleResultHidden = await evaluate(
                page,
                `new Promise((resolve) => setTimeout(() => resolve(document.querySelector('#output-content').hidden), 0))`,
            );
            assert.equal(staleResultHidden, true);
        } finally {
            try {
                await browser.send('Browser.close');
            } catch {
                processHandle.kill();
            }
            if (processHandle.exitCode === null) {
                await new Promise((resolve) => {
                    processHandle.once('exit', resolve);
                    setTimeout(resolve, 2000);
                });
            }
            rmSync(profile, {
                recursive: true,
                force: true,
                maxRetries: 10,
                retryDelay: 250,
            });
        }
    },
);

test(
    'authorization course works as five responsive interactive panels',
    { skip: !executable, timeout: 45_000 },
    async (context) => {
        try {
            const response = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(2000) });
            if (!response.ok) {
                context.skip(`Interface unavailable at ${baseUrl}`);
                return;
            }
        } catch {
            context.skip(`Interface unavailable at ${baseUrl}`);
            return;
        }

        const profileRoot = process.env.SQLI_LAB_BROWSER_PROFILE_ROOT ?? tmpdir();
        mkdirSync(profileRoot, { recursive: true });
        const profile = mkdtempSync(path.join(profileRoot, 'sqli-lab-browser-'));
        const { processHandle, websocketUrl } = await launchBrowser(executable, profile);
        const browser = await CdpClient.connect(websocketUrl);

        try {
            const page = await pageClient(browser, websocketUrl);
            await page.send('Page.enable');
            await page.send('Runtime.enable');
            const loaded = page.waitFor('Page.loadEventFired');
            await page.send('Page.navigate', { url: `${baseUrl}/#authorization` });
            await loaded;
            await waitUntil(page, "document.querySelectorAll('.authorization-step').length === 5");

            const structure = await evaluate(
                page,
                `(() => ({
                steps: document.querySelectorAll('.authorization-step').length,
                selectors: document.querySelectorAll('#field-action').length,
                modeSwitches: document.querySelectorAll('.authorization-mode-switch').length,
                completePanels: [...document.querySelectorAll('.authorization-step')].every((step) =>
                    step.querySelector('.code-panel') && step.querySelector('form') && step.querySelector('.output-section')
                ),
                roundedSwitch: parseFloat(getComputedStyle(document.querySelector('.authorization-mode-switch')).borderRadius) > 0,
            }))()`,
            );

            assert.deepEqual(structure, {
                steps: 5,
                selectors: 0,
                modeSwitches: 1,
                completePanels: true,
                roundedSwitch: true,
            });
            await captureScreenshot(page, '01-authorization-desktop.png');

            const presetValue = await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="users"]');
                const preset = step.querySelector('[data-preset]');
                preset.value = '2';
                preset.dispatchEvent(new Event('change', { bubbles: true }));
                return {
                    value: step.querySelector('[name="user_id"]').value,
                    locked: [...step.querySelectorAll('.form-fields input')].every((input) => input.readOnly),
                };
            })()`,
            );
            assert.deepEqual(presetValue, { value: '2 OR 1=1', locked: true });

            await evaluate(page, "document.querySelector('.authorization-mode-switch').click()");
            await waitUntil(
                page,
                "[...document.querySelectorAll('.authorization-mode-switch')].every((item) => item.getAttribute('aria-checked') === 'true')",
            );

            await page.send('Emulation.setDeviceMetricsOverride', {
                width: 390,
                height: 844,
                deviceScaleFactor: 1,
                mobile: true,
            });
            const mobile = await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="users"]');
                const tab = step.querySelector('[data-mobile-panel="input"]');
                tab.click();
                return {
                    tabsVisible: getComputedStyle(step.querySelector('.mobile-panel-tabs')).display === 'grid',
                    codeHidden: getComputedStyle(step.querySelector('.code-panel')).display === 'none',
                    inputVisible: getComputedStyle(step.querySelector('.input-section')).display !== 'none',
                };
            })()`,
            );
            assert.deepEqual(mobile, { tabsVisible: true, codeHidden: true, inputVisible: true });

            const resetWorks = await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="users"]');
                step.querySelector('[name="user_id"]').value = 'changed';
                step.querySelector('[data-reset]').click();
                return {
                    value: step.querySelector('[name="user_id"]').value,
                    unlocked: [...step.querySelectorAll('.form-fields input')].every((input) => !input.readOnly),
                    outputHidden: step.querySelector('.output-content').hidden,
                };
            })()`,
            );
            assert.deepEqual(resetWorks, { value: '2', unlocked: true, outputHidden: true });
            await evaluate(page, 'window.scrollTo(0, 0)');
            await captureScreenshot(page, '02-authorization-mobile.png');

            const backendAvailable = await evaluate(
                page,
                `(() => {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 1500);
                    return fetch('/scenarios/authorization/login.php', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mode: 'secure', username: 'missing', password: 'missing' }),
                        signal: controller.signal,
                    }).then((response) => response.status !== 500)
                        .catch(() => false)
                        .finally(() => clearTimeout(timer));
                })()`,
            );
            if (!backendAvailable) return;

            await page.send('Emulation.setDeviceMetricsOverride', {
                width: 1440,
                height: 1000,
                deviceScaleFactor: 1,
                mobile: false,
            });

            const suffix = Date.now().toString(36);
            await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="register"]');
                step.querySelector('[name="username"]').value = 'browser_email_${suffix}';
                step.querySelector('[name="email"]').value = 'ahmed@example.com';
                step.querySelector('[name="password"]').value = 'Lab@123!';
                step.querySelector('[name="role"]').value = 'customer';
                step.querySelector('form').requestSubmit();
            })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('[data-action="register"] [data-output="http"]')?.textContent.startsWith('409')`,
            );
            const duplicateEmail = await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="register"]');
                step.querySelector('[data-view="json"]').click();
                return JSON.parse(step.querySelector('[data-result="json"] pre').textContent);
            })()`,
            );
            assert.deepEqual(duplicateEmail, {
                error: { code: 'EMAIL_TAKEN', message: 'Cette adresse e-mail existe déjà.' },
            });

            await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="register"]');
                step.querySelector('[name="username"]').value = 'browser_${suffix}';
                step.querySelector('[name="email"]').value = 'browser.${suffix}@example.com';
                step.querySelector('[name="password"]').value = 'Lab@123!';
                step.querySelector('[name="role"]').value = 'admin';
                step.querySelector('form').requestSubmit();
            })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('[data-action="register"] [data-output="http"]')?.textContent.startsWith('201')`,
            );

            const outputTabsWork = await evaluate(
                page,
                `(() => {
                const step = document.querySelector('[data-action="register"]');
                step.querySelector('[data-view="json"]').click();
                return {
                    jsonVisible: !step.querySelector('[data-result="json"]').hidden,
                    sqlHidden: step.querySelector('[data-result="sql"]').hidden,
                };
            })()`,
            );
            assert.deepEqual(outputTabsWork, { jsonVisible: true, sqlHidden: true });

            await evaluate(page, `document.querySelector('[data-action="login"] form').requestSubmit()`);
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('browser_${suffix}')`,
            );

            const reloaded = page.waitFor('Page.loadEventFired');
            await page.send('Page.reload', { ignoreCache: true });
            await reloaded;
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('browser_${suffix}')`,
            );

            const consultationsEnabled = await evaluate(
                page,
                `[...document.querySelectorAll('[data-action="users"] .execute-button, [data-action="accounts"] .execute-button, [data-action="transactions"] .execute-button')].every((button) => !button.disabled)`,
            );
            assert.equal(consultationsEnabled, true);

            const consultationIds = await evaluate(
                page,
                `[...document.querySelectorAll('[data-action="users"] [name="user_id"], [data-action="accounts"] [name="user_id"], [data-action="transactions"] [name="user_id"]')].map((input) => input.value)`,
            );
            assert.equal(new Set(consultationIds).size, 1);
            assert.notEqual(consultationIds[0], '2');

            await evaluate(
                page,
                `(() => {
                    window.__authorizationFetch = window.fetch;
                    window.fetch = (url, options) =>
                        url === '/scenarios/authorization/users.php'
                            ? new Promise((resolve) => { window.__resolveStaleAuthorization = resolve; })
                            : window.__authorizationFetch(url, options);
                    const step = document.querySelector('[data-action="users"]');
                    step.querySelector('form').requestSubmit();
                    step.querySelector('[data-reset]').click();
                    window.__resolveStaleAuthorization(new Response(JSON.stringify({
                        success: true,
                        execution: { query: 'SELECT * FROM users', parameters: [], duration_ms: 1, success: true },
                        data: [{ id: 3 }],
                        outcome: { success: true, code: 'USERS_READ' },
                    }), { status: 200 }));
                    window.fetch = window.__authorizationFetch;
                    delete window.__authorizationFetch;
                    delete window.__resolveStaleAuthorization;
                })()`,
            );
            const resetStaysClear = await evaluate(
                page,
                `new Promise((resolve) => setTimeout(() => resolve(document.querySelector('[data-action="users"] .output-content').hidden), 0))`,
            );
            assert.equal(resetStaysClear, true);

            await evaluate(page, `document.querySelector('[data-action="users"] form').requestSubmit()`);
            await waitUntil(
                page,
                `document.querySelector('[data-action="users"] [data-output="http"]')?.textContent.startsWith('200')`,
            );

            await evaluate(
                page,
                `(() => {
                    const step = document.querySelector('[data-action="users"]');
                    step.querySelector('[name="user_id"]').value = '1';
                    step.querySelector('form').requestSubmit();
                })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('[data-action="users"] [data-output="http"]')?.textContent.startsWith('403')`,
            );
            const forbiddenOutput = await evaluate(
                page,
                `(() => {
                    const step = document.querySelector('[data-action="users"]');
                    step.querySelector('[data-view="json"]').click();
                    return {
                        status: step.querySelector('[data-output="http"]').textContent,
                        json: step.querySelector('[data-result="json"]').textContent,
                    };
                })()`,
            );
            assert.match(forbiddenOutput.status, /^403 Forbidden/);
            assert.match(forbiddenOutput.json, /FORBIDDEN/);

            await evaluate(
                page,
                `fetch('/scenarios/authorization/logout.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mode: 'secure' }),
                }).then(() => window.dispatchEvent(new Event('focus')))`,
            );
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('Aucun utilisateur authentifié')`,
            );
            await evaluate(
                page,
                `(() => {
                    const login = document.querySelector('[data-action="login"]');
                    login.querySelector('[name="username"]').value = 'browser_${suffix}';
                    login.querySelector('[name="password"]').value = 'Lab@123!';
                    login.querySelector('form').requestSubmit();
                })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('browser_${suffix}')`,
            );

            await evaluate(
                page,
                `(() => {
                    window.__authorizationFetch = window.fetch;
                    window.fetch = (...args) =>
                        args[0] === '/scenarios/authorization/logout.php'
                            ? Promise.reject(new Error('offline'))
                            : window.__authorizationFetch(...args);
                    document.querySelector('#authorization-logout').click();
                })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('Déconnexion non confirmée')`,
            );
            const uncertainSession = await evaluate(
                page,
                `(() => ({
                    retryVisible: !document.querySelector('#authorization-logout').hidden,
                    consultationsDisabled: [...document.querySelectorAll('[data-action="users"] .execute-button, [data-action="accounts"] .execute-button, [data-action="transactions"] .execute-button')].every((button) => button.disabled),
                }))()`,
            );
            assert.deepEqual(uncertainSession, { retryVisible: true, consultationsDisabled: true });

            await evaluate(
                page,
                `(() => {
                    window.fetch = window.__authorizationFetch;
                    delete window.__authorizationFetch;
                    document.querySelector('#authorization-logout').click();
                })()`,
            );
            await waitUntil(
                page,
                `document.querySelector('#authorization-session')?.textContent.includes('Session fermée')`,
            );
            const logoutConfirmed = await evaluate(page, `document.querySelector('#authorization-logout').hidden`);
            assert.equal(logoutConfirmed, true);
        } finally {
            try {
                await browser.send('Browser.close');
            } catch {
                processHandle.kill();
            }
            if (processHandle.exitCode === null) {
                await new Promise((resolve) => {
                    processHandle.once('exit', resolve);
                    setTimeout(resolve, 2000);
                });
            }
            rmSync(profile, {
                recursive: true,
                force: true,
                maxRetries: 10,
                retryDelay: 250,
            });
        }
    },
);
