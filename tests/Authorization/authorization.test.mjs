import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { apiRequest, assertErrorEnvelope, assertSuccessEnvelope } from '../Support/api-client.mjs';

const endpoints = {
    register: '/scenarios/authorization/register.php',
    login: '/scenarios/authorization/login.php',
    users: '/scenarios/authorization/users.php',
    accounts: '/scenarios/authorization/accounts.php',
    transactions: '/scenarios/authorization/transactions.php',
    logout: '/scenarios/authorization/logout.php',
    status: '/scenarios/authorization/status.php',
};

const validBodies = {
    register: {
        mode: 'insecure',
        username: 'contract_user',
        email: 'contract@example.com',
        password: 'Contract@123!',
        role: 'customer',
    },
    login: { mode: 'insecure', username: 'ahmed', password: 'Ahmed@123!' },
    users: { mode: 'insecure', user_id: '2', order_by: 'id ASC' },
    accounts: { mode: 'insecure', user_id: '2', order_by: 'id ASC' },
    transactions: { mode: 'insecure', user_id: '2', order_by: 'id ASC' },
    logout: { mode: 'insecure' },
    status: { mode: 'insecure' },
};

const requiredFields = {
    register: ['username', 'email', 'password', 'role'],
    login: ['username', 'password'],
    users: ['user_id', 'order_by'],
    accounts: ['user_id', 'order_by'],
    transactions: ['user_id', 'order_by'],
    logout: [],
    status: [],
};

function uniqueAccount(prefix) {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    return {
        username: `${prefix}_${suffix}`,
        email: `${prefix}.${suffix}@example.com`,
        password: 'Lab@123!',
    };
}

function emailWithLength(length, prefix) {
    const suffix = Math.random().toString(36).slice(2, 8);
    const local = `${prefix}_${suffix}`.padEnd(50, 'a').slice(0, 50);
    const finalLabelLength = length - local.length - 69;

    return `${local}@${'b'.repeat(63)}.${'c'.repeat(finalLabelLength)}.com`;
}

function sessionCookie(result) {
    const values =
        typeof result.headers.getSetCookie === 'function'
            ? result.headers.getSetCookie()
            : [result.headers.get('set-cookie') ?? ''];
    const sessionCookies = values.flatMap((value) => value.match(/PHPSESSID=[^;,\s]+/g) ?? []);

    return sessionCookies.at(-1) ?? '';
}

async function login(mode, account = { username: 'ahmed', password: 'Ahmed@123!' }) {
    const result = await apiRequest(endpoints.login, { body: { mode, ...account } });
    assertSuccessEnvelope(result, 'authorization', mode);
    assert.doesNotMatch(result.json.execution.query, /vuln_users/i);
    assert.notEqual(sessionCookie(result), '');
    return { result, cookie: sessionCookie(result) };
}

describe('authorization endpoint contracts', () => {
    for (const [action, endpoint] of Object.entries(endpoints)) {
        test(`${action} accepts POST only`, async () => {
            const result = await apiRequest(endpoint, { method: 'GET' });
            assertErrorEnvelope(result, {
                scenario: 'authorization',
                status: 405,
                code: 'METHOD_NOT_ALLOWED',
            });
            assert.equal(result.headers.get('allow'), 'POST');
        });

        test(`${action} rejects malformed, scalar and empty JSON`, async () => {
            for (const body of ['', '{', '42', 'null', '[]']) {
                const result = await apiRequest(endpoint, {
                    headers: { 'content-type': 'application/json' },
                    body,
                });
                assert.equal(result.status, 400);
                assert.ok(['INVALID_JSON', 'INVALID_INPUT'].includes(result.json.error.code));
            }
        });

        test(`${action} rejects every invalid execution mode`, async () => {
            for (const mode of [undefined, null, '', 'other', 1, true, {}]) {
                const body = { ...validBodies[action] };
                if (mode === undefined) delete body.mode;
                else body.mode = mode;
                const result = await apiRequest(endpoint, { body });
                assertErrorEnvelope(result, {
                    scenario: 'authorization',
                    status: 400,
                    code: 'INVALID_INPUT',
                });
            }
        });

        for (const field of requiredFields[action]) {
            test(`${action} validates ${field} independently`, async () => {
                for (const invalid of [undefined, null, '', 0, false, [], {}]) {
                    const body = { ...validBodies[action] };
                    body.username =
                        body.username === 'contract_user'
                            ? `contract_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
                            : body.username;
                    body.email = body.username ? `${body.username}@example.com` : body.email;
                    if (invalid === undefined) delete body[field];
                    else body[field] = invalid;
                    const result = await apiRequest(endpoint, { body });
                    assert.equal(result.status, 400);
                    assert.equal(result.json.error.code, 'INVALID_INPUT');
                }
            });
        }
    }

    test('register accepts values exactly on every length boundary', async () => {
        const boundaryBodies = [
            {
                mode: 'insecure',
                username: Math.random().toString(36).slice(2, 5).padEnd(3, 'a'),
                email: emailWithLength(150, 'minimum'),
                password: '12345678',
                role: 'admin',
            },
            {
                mode: 'secure',
                username: `maximum_${Math.random().toString(36).slice(2, 8)}`.padEnd(50, 'a'),
                email: emailWithLength(150, 'maximum'),
                password: 'p'.repeat(64),
                role: 'customer',
            },
        ];

        for (const body of boundaryBodies) {
            assert.equal(body.username.length === 3 || body.username.length === 50, true);
            assert.equal(body.email.length, 150);
            assert.equal(body.password.length === 8 || body.password.length === 64, true);

            const result = await apiRequest(endpoints.register, { body });
            assertSuccessEnvelope(result, 'authorization', body.mode, 201);
        }
    });

    test('register rejects values immediately outside every boundary in both modes', async () => {
        const invalidValues = {
            username: ['ab', 'a'.repeat(51), 'invalid-name'],
            email: ['invalid-email', emailWithLength(151, 'oversized')],
            password: ['p'.repeat(7), 'p'.repeat(65)],
            role: ['owner', 'ADMIN'],
        };

        for (const mode of ['insecure', 'secure']) {
            for (const [field, values] of Object.entries(invalidValues)) {
                for (const value of values) {
                    const account = uniqueAccount(`invalid_${field}`);
                    const result = await apiRequest(endpoints.register, {
                        body: { mode, ...account, role: 'customer', [field]: value },
                    });
                    assertErrorEnvelope(result, {
                        scenario: 'authorization',
                        mode,
                        status: 400,
                        code: 'INVALID_INPUT',
                    });
                }
            }
        }
    });
});

describe('authorization learning flow', () => {
    for (const mode of ['insecure', 'secure']) {
        test(`creates a complete ${mode} account atomically`, async () => {
            const account = uniqueAccount(`flow_${mode}`);
            const registration = await apiRequest(endpoints.register, {
                body: { mode, ...account, role: 'admin' },
            });
            assertSuccessEnvelope(registration, 'authorization', mode, 201);
            assert.doesNotMatch(registration.json.execution.query, /vuln_users/i);
            const user = registration.json.data[0];

            if (mode === 'insecure') {
                assert.equal(user.role, 'admin');
                assert.equal(user.password, account.password);
                assert.equal(Object.hasOwn(user, 'password_hash'), false);
            } else {
                assert.equal(user.role, 'customer');
                assert.equal(Object.hasOwn(user, 'password'), false);
                assert.match(user.password_hash, /^\$argon2id\$/);
            }

            const authentication = await login(mode, account);
            const mirroredMode = mode === 'insecure' ? 'secure' : 'insecure';
            const mirroredAuthentication = await login(mirroredMode, account);
            assert.equal(Number(mirroredAuthentication.result.json.data[0].id), Number(user.id));
            assert.equal(
                mirroredAuthentication.result.json.data[0].role,
                mirroredMode === 'insecure' ? 'admin' : 'customer',
            );
            const request = (action) =>
                apiRequest(endpoints[action], {
                    headers: { cookie: authentication.cookie },
                    body: { mode, user_id: String(user.id), order_by: 'id ASC' },
                });
            const ownUser = await request('users');
            const accounts = await request('accounts');
            const transactions = await request('transactions');

            assertSuccessEnvelope(ownUser, 'authorization', mode);
            assertSuccessEnvelope(accounts, 'authorization', mode);
            assertSuccessEnvelope(transactions, 'authorization', mode);
            const expectedUserColumns = ['created_at', 'email', 'id', 'role', 'updated_at', 'username'];
            expectedUserColumns.push(mode === 'insecure' ? 'password' : 'password_hash');
            assert.deepEqual(Object.keys(ownUser.json.data[0]).sort(), expectedUserColumns.sort());
            assert.equal(accounts.json.data.length, 2);
            const mirroredAccounts = await apiRequest(endpoints.accounts, {
                headers: { cookie: mirroredAuthentication.cookie },
                body: { mode: mirroredMode, user_id: String(user.id), order_by: 'id ASC' },
            });
            assertSuccessEnvelope(mirroredAccounts, 'authorization', mirroredMode);
            assert.deepEqual(
                mirroredAccounts.json.data.map((row) => row.id),
                accounts.json.data.map((row) => row.id),
            );
            const checking = accounts.json.data.find((row) => row.type === 'checking');
            const savings = accounts.json.data.find((row) => row.type === 'savings');
            assert.equal(Number(checking.balance), 0);
            assert.equal(Number(savings.balance), 10_000);
            assert.equal(transactions.json.data.length, 2);
            assert.ok(transactions.json.data.every((row) => Number(row.amount) === 10_000));
            assert.ok(transactions.json.data.some((row) => Number(row.receiver_id) === Number(checking.id)));
            assert.ok(
                transactions.json.data.some(
                    (row) =>
                        Number(row.sender_id) === Number(checking.id) && Number(row.receiver_id) === Number(savings.id),
                ),
            );
        });
    }

    for (const mode of ['insecure', 'secure']) {
        test(`returns 401 for invalid credentials in ${mode} mode`, async () => {
            const result = await apiRequest(endpoints.login, {
                body: { mode, username: 'ahmed', password: 'incorrect' },
            });
            assert.equal(result.status, 401);
            assert.equal(result.json.success, true);
            assert.equal(result.json.execution.success, true);
            assert.equal(result.json.outcome.code, 'INVALID_CREDENTIALS');
        });

        test(`failed ${mode} login invalidates an existing session`, async () => {
            const { cookie } = await login(mode);
            const failure = await apiRequest(endpoints.login, {
                headers: { cookie },
                body: { mode, username: 'ahmed', password: 'incorrect' },
            });
            assert.equal(failure.status, 401);
            assert.equal(failure.json.outcome.code, 'INVALID_CREDENTIALS');

            const consultation = await apiRequest(endpoints.users, {
                headers: { cookie },
                body: { mode, user_id: '2', order_by: 'id ASC' },
            });
            assert.equal(consultation.status, 401);
            assert.equal(consultation.json.outcome.code, 'AUTHENTICATION_REQUIRED');
        });

        test(`GET login does not close an existing ${mode} session`, async () => {
            const { cookie } = await login(mode);
            const rejected = await apiRequest(endpoints.login, { method: 'GET', headers: { cookie } });
            assert.equal(rejected.status, 405);

            const consultation = await apiRequest(endpoints.users, {
                headers: { cookie },
                body: { mode, user_id: '2', order_by: 'id ASC' },
            });
            assertSuccessEnvelope(consultation, 'authorization', mode);
        });

        test(`invalid ${mode} login requests also invalidate an existing session`, async () => {
            const failures = [
                { body: { mode, username: 'ahmed' }, status: 400, code: 'INVALID_INPUT' },
                { body: '{', status: 400, code: 'INVALID_JSON' },
            ];

            if (mode === 'insecure') {
                failures.push({
                    body: { mode, username: "ahmed' ORDER BY invalid syntax -- ", password: 'anything' },
                    status: 500,
                    code: 'SQL_ERROR',
                });
            }

            for (const failure of failures) {
                const { cookie } = await login(mode);
                const result = await apiRequest(endpoints.login, {
                    headers: { cookie },
                    body: failure.body,
                });
                assert.equal(result.status, failure.status);
                assert.equal(result.json.outcome.code, failure.code);

                const consultation = await apiRequest(endpoints.users, {
                    headers: { cookie },
                    body: { mode, user_id: '2', order_by: 'id ASC' },
                });
                assert.equal(consultation.status, 401);
                assert.equal(consultation.json.outcome.code, 'AUTHENTICATION_REQUIRED');
            }
        });
    }

    test('new users in both modes receive distinct identifiers and bank accounts', async () => {
        const registrations = [];
        for (const mode of ['insecure', 'secure', 'insecure', 'secure']) {
            const account = uniqueAccount(`shared_id_${mode}`);
            const result = await apiRequest(endpoints.register, {
                body: { mode, ...account, role: 'customer' },
            });
            assertSuccessEnvelope(result, 'authorization', mode, 201);
            registrations.push({ mode, account, id: result.json.data[0].id });
        }

        assert.equal(new Set(registrations.map(({ id }) => id)).size, registrations.length);
        const accountNumbers = [];
        for (const { mode, account, id } of registrations) {
            const { cookie } = await login(mode, account);
            const result = await apiRequest(endpoints.accounts, {
                headers: { cookie },
                body: { mode, user_id: String(id), order_by: 'id ASC' },
            });
            assertSuccessEnvelope(result, 'authorization', mode);
            assert.equal(result.json.data.length, 2);
            assert.ok(result.json.data.every((row) => Number(row.user_id) === Number(id)));
            accountNumbers.push(...result.json.data.map((row) => row.account_number));
        }
        assert.equal(new Set(accountNumbers).size, accountNumbers.length);
    });

    for (const action of ['users', 'accounts', 'transactions']) {
        test(`${action} requires a matching authenticated session`, async () => {
            const anonymous = await apiRequest(endpoints[action], {
                body: { mode: 'secure', user_id: '2', order_by: 'id ASC' },
            });
            assert.equal(anonymous.status, 401);
            assert.equal(anonymous.json.outcome.code, 'AUTHENTICATION_REQUIRED');

            const { cookie } = await login('secure');
            const mismatch = await apiRequest(endpoints[action], {
                headers: { cookie },
                body: { mode: 'insecure', user_id: '2', order_by: 'id ASC' },
            });
            assert.equal(mismatch.status, 401);
        });

        test(`${action} returns 403 for another user resource in secure mode`, async () => {
            const { cookie } = await login('secure');
            const result = await apiRequest(endpoints[action], {
                headers: { cookie },
                body: { mode: 'secure', user_id: '3', order_by: 'id ASC' },
            });

            assert.equal(result.status, 403);
            assert.equal(result.json.transport.status, 403);
            assert.equal(result.json.outcome.success, false);
            assert.equal(result.json.outcome.code, 'FORBIDDEN');
            assert.equal(result.json.error.code, 'FORBIDDEN');
            assert.equal(result.json.execution, null);
        });

        test(`${action} rejects every invalid secure user identifier`, async () => {
            const { cookie } = await login('secure');

            for (const userId of ['0', '-1', '1.5', 'abc']) {
                const result = await apiRequest(endpoints[action], {
                    headers: { cookie },
                    body: { mode: 'secure', user_id: userId, order_by: 'id ASC' },
                });
                assertErrorEnvelope(result, {
                    scenario: 'authorization',
                    mode: 'secure',
                    status: 400,
                    code: 'INVALID_INPUT',
                });
                assert.equal(result.json.execution, null);
            }
        });

        test(`${action} expands through SQL only in insecure mode`, async () => {
            const insecure = await login('insecure');
            const secure = await login('secure');
            const body = { user_id: '2 OR 1=1', order_by: 'id DESC' };
            const vulnerableResult = await apiRequest(endpoints[action], {
                headers: { cookie: insecure.cookie },
                body: { mode: 'insecure', ...body },
            });
            const protectedResult = await apiRequest(endpoints[action], {
                headers: { cookie: secure.cookie },
                body: { mode: 'secure', user_id: '2', order_by: body.order_by },
            });
            const rejectedInjection = await apiRequest(endpoints[action], {
                headers: { cookie: secure.cookie },
                body: { mode: 'secure', ...body },
            });
            assertSuccessEnvelope(vulnerableResult, 'authorization', 'insecure');
            assertSuccessEnvelope(protectedResult, 'authorization', 'secure');
            assert.doesNotMatch(vulnerableResult.json.execution.query, /vuln_users/i);
            assert.ok(vulnerableResult.json.data.length > protectedResult.json.data.length);
            assert.equal(rejectedInjection.status, 400);
            assert.equal(rejectedInjection.json.outcome.code, 'INVALID_INPUT');
        });

        test(`${action} preserves the SQL trace when execution fails`, async () => {
            const { cookie } = await login('insecure');
            const result = await apiRequest(endpoints[action], {
                headers: { cookie },
                body: { mode: 'insecure', user_id: '2', order_by: 'invalid syntax' },
            });
            assert.equal(result.status, 500);
            assert.equal(result.json.execution.success, false);
            assert.equal(typeof result.json.execution.query, 'string');
            assert.doesNotMatch(result.json.execution.query, /vuln_users/i);
            assert.ok(Array.isArray(result.json.execution.parameters));
            assert.equal(result.json.outcome.code, 'SQL_ERROR');
        });
    }

    const allowedOrderByColumns = {
        users: ['id', 'username', 'email', 'role', 'created_at', 'updated_at'],
        accounts: ['id', 'user_id', 'account_number', 'type', 'created_at', 'updated_at'],
        transactions: ['id', 'sender_id', 'receiver_id', 'description', 'created_at'],
    };
    const excludedOrderByColumns = {
        users: ['password', 'password_hash'],
        accounts: ['balance'],
        transactions: ['amount'],
    };

    for (const [action, columns] of Object.entries(allowedOrderByColumns)) {
        test(`${action} accepts every secure ORDER BY allowlist entry and direction`, async () => {
            const { cookie } = await login('secure');

            for (const column of columns) {
                for (const direction of ['ASC', 'DESC', 'asc', 'desc']) {
                    const result = await apiRequest(endpoints[action], {
                        headers: { cookie },
                        body: { mode: 'secure', user_id: '2', order_by: `${column} ${direction}` },
                    });
                    assertSuccessEnvelope(result, 'authorization', 'secure');
                }
            }
        });

        test(`${action} rejects every invalid secure ORDER BY expression`, async () => {
            const { cookie } = await login('secure');
            const validColumn = columns[0];
            const invalidExpressions = [
                'unknown ASC',
                `${validColumn} SIDEWAYS`,
                `${validColumn} ASC NULLS FIRST`,
                `${validColumn} ASC; SELECT 1`,
                'IF(role="admin", 0, id) ASC',
                ...excludedOrderByColumns[action].map((column) => `${column} ASC`),
            ];

            for (const orderBy of invalidExpressions) {
                const result = await apiRequest(endpoints[action], {
                    headers: { cookie },
                    body: { mode: 'secure', user_id: '2', order_by: orderBy },
                });
                assertErrorEnvelope(result, {
                    scenario: 'authorization',
                    mode: 'secure',
                    status: 400,
                    code: 'INVALID_INPUT',
                });
                assert.equal(result.json.execution, null);
            }
        });
    }

    test('duplicate username and email return distinct conflicts in both modes', async () => {
        for (const mode of ['insecure', 'secure']) {
            for (const [field, value, code, message] of [
                ['username', 'ahmed', 'USERNAME_TAKEN', "Ce nom d'utilisateur existe déjà."],
                ['email', 'ahmed@example.com', 'EMAIL_TAKEN', 'Cette adresse e-mail existe déjà.'],
            ]) {
                const body = { mode, ...uniqueAccount('duplicate'), role: 'customer', [field]: value };
                const result = await apiRequest(endpoints.register, { body });

                assertErrorEnvelope(result, { scenario: 'authorization', mode, status: 409, code });
                assert.equal(result.json.execution.success, false);
                assert.match(result.json.execution.query, /INSERT INTO users/);
                assert.doesNotMatch(result.json.execution.query, /vuln_users/i);
                if (mode === 'secure') assert.equal(result.json.error.message, message);
            }
        }
    });

    test('logout invalidates the session', async () => {
        const { cookie } = await login('secure');
        const logout = await apiRequest(endpoints.logout, {
            headers: { cookie },
            body: { mode: 'secure' },
        });
        assert.equal(logout.status, 200);
        assert.equal(logout.json.outcome.code, 'SIGNED_OUT');

        const consultation = await apiRequest(endpoints.users, {
            headers: { cookie },
            body: { mode: 'secure', user_id: '2', order_by: 'id ASC' },
        });
        assert.equal(consultation.status, 401);
    });

    test('status reports the active server session across requested modes and after logout', async () => {
        const { cookie } = await login('secure');
        const active = await apiRequest(endpoints.status, {
            headers: { cookie },
            body: { mode: 'insecure' },
        });
        assert.equal(active.status, 200);
        assert.equal(active.json.outcome.code, 'SESSION_ACTIVE');
        assert.equal(active.json.data.authenticated, true);
        assert.equal(active.json.data.mode, 'secure');
        assert.equal(active.json.data.user.username, 'ahmed');

        await apiRequest(endpoints.logout, { headers: { cookie }, body: { mode: 'secure' } });
        const inactive = await apiRequest(endpoints.status, {
            headers: { cookie },
            body: { mode: 'insecure' },
        });
        assert.equal(inactive.status, 200);
        assert.equal(inactive.json.outcome.code, 'SESSION_INACTIVE');
        assert.equal(inactive.json.data.authenticated, false);
        assert.equal(inactive.json.data.user, null);
    });
});
