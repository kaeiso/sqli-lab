import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => readFile(path.join(root, file), 'utf8');

describe('frontend source coverage', () => {
    test('defines all eight scenarios and all five authorization panels', async () => {
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');

        for (const id of ['auth', 'numeric', 'union', 'errors', 'blind-bool', 'blind-time', 'order-by']) {
            assert.match(app, new RegExp(`id: ['"]${id}['"]`));
        }

        for (const action of ['register', 'login', 'users', 'accounts', 'transactions']) {
            assert.match(authorization, new RegExp(`action: ['"]${action}['"]`));
            assert.match(authorization, new RegExp(`/scenarios/authorization/${action}\\.php`));
        }
    });

    test('keeps SQL, JSON, reset and responsive panel controls available without copy actions', async () => {
        const original = await read('public/index.php');
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');

        assert.match(original, /data-mobile-panel="code"/);
        assert.match(original, /data-mobile-panel="input"/);
        assert.match(original, /data-mobile-panel="output"/);
        assert.match(original, /id="reset-button"/);
        assert.doesNotMatch(original, /id="copy-(?:payload|query|json)"/);

        assert.match(original, /id="sql-output"/);
        assert.match(original, /id="json-output"/);
        assert.match(app, /selectOutputView/);
        assert.match(authorization, /aria-controls/);
        assert.match(authorization, /aria-labelledby/);
        assert.match(authorization, /data-reset/);
        assert.doesNotMatch(app, /cell-copy|copyGenericTrace/);
        assert.doesNotMatch(authorization, /data-copy|cell-copy|copyTrace/);
    });

    test('shows both user representations in the registration example without a monolithic endpoint', async () => {
        const authorization = await read('public/assets/authorization.js');

        assert.match(authorization, /vuln_users/);
        assert.match(authorization, /password_hash/);
        assert.doesNotMatch(authorization, /scenarios\/authorization\.php/);
    });

    test('uses one global authorization mode switch and locks selected examples', async () => {
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');
        const switches = authorization.match(/class="mode-switch authorization-mode-switch"/g) ?? [];

        assert.equal(switches.length, 1);
        assert.match(app, /function setScenarioFieldsLocked/);
        assert.match(app, /field\.readOnly = locked/);
        assert.match(authorization, /function setStepFieldsLocked/);
        assert.match(authorization, /field\.readOnly = locked/);
    });

    test('keeps the requested banking context and realistic examples', async () => {
        const original = await read('public/index.php');
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');

        for (const table of ['users', 'accounts', 'transactions']) {
            assert.match(original, new RegExp(`<code>${table}</code>`));
        }
        assert.match(original, /Exemple PHP/);
        assert.match(authorization, /Exemple PHP/);
        assert.doesNotMatch(`${original}\n${authorization}`, /Exemple backend/);
        assert.match(app, /Compte émetteur absent/);
        assert.match(app, /UNION incompatible/);
        assert.match(authorization, /value: 'ahmed'/);
        assert.match(authorization, /value: 'Ahmed@123!'/);
    });

    test('excludes sensitive or monetary columns from secure authorization sort allowlists', async () => {
        const authorization = await read('public/assets/authorization.js');

        assert.match(authorization, /\['id', 'username', 'email', 'role', 'created_at', 'updated_at'\]/);
        assert.match(authorization, /\['id', 'user_id', 'account_number', 'type', 'created_at', 'updated_at'\]/);
        assert.match(authorization, /\['id', 'sender_id', 'receiver_id', 'description', 'created_at'\]/);
    });

    test('uses the official Dracula palette without gradients', async () => {
        const styles = await read('public/assets/style.css');

        for (const color of [
            '#282a36',
            '#44475a',
            '#f8f8f2',
            '#6272a4',
            '#8be9fd',
            '#50fa7b',
            '#ffb86c',
            '#ff79c6',
            '#bd93f9',
            '#ff5555',
            '#f1fa8c',
        ]) {
            assert.match(styles.toLowerCase(), new RegExp(color));
        }
        assert.doesNotMatch(styles, /linear-gradient|radial-gradient|conic-gradient/i);
    });

    test('keeps instructional and interactive text on a readable Dracula color', async () => {
        const styles = await read('public/assets/style.css');

        for (const selector of [
            '.observation',
            '.mode-control span',
            '.output-tab',
            '.output-placeholder',
            '.execution-details dt',
            '.execution-details dd.metric-muted',
            '.empty-result',
            '.section-introduction p',
        ]) {
            const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            assert.match(styles, new RegExp(`${escapedSelector}\\s*\\{[^}]*color:\\s*var\\(--purple\\)`, 's'));
        }
    });

    test('presents the main interface as the course rather than an alternative variant', async () => {
        const original = await read('public/index.php');

        assert.match(original, /Ce parcours reprend les sept scénarios/);
        assert.doesNotMatch(original, /Cette variante reprend/);
    });

    test('keeps the visible French course copy free of known accent regressions', async () => {
        const original = await read('public/index.php');
        const authorization = await read('public/assets/authorization.js');
        const visibleCopy = `${original}\n${authorization}`;

        assert.doesNotMatch(
            visibleCopy,
            /accés|posséde|problémes|protége|priviléges|déjé|empéche|Paramêtres|utiles é|suffit é|résultat é|<strong>é observer/,
        );
        assert.match(authorization, /<strong>À observer<\/strong>/);
    });

    test('keeps one stylesheet and complete course navigation', async () => {
        const original = await read('public/index.php');
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');

        assert.match(original, /assets\/style\.css/);
        assert.doesNotMatch(original, /assets\/course\.css/);
        assert.match(original, /id="scenario-pagination"/);
        assert.match(app, /function renderPagination/);
        assert.match(authorization, /class="authorization-step-nav"/);
        assert.match(authorization, /data-step-target/);
    });

    test('provides self-contained examples and accessible panel relationships', async () => {
        const original = await read('public/index.php');
        const app = await read('public/assets/app.js');
        const authorization = await read('public/assets/authorization.js');

        assert.match(authorization, /function createStarterAccounts\(PDO \$pdo, int \$userId, string \$mode\): void/);
        assert.match(authorization, /function transferFunds\(/);
        assert.match(authorization, /function allowOrderBy\(string \$value, array \$allowedColumns\): string/);
        assert.match(original, /role="tabpanel" aria-labelledby="lesson-code-tab code-title"/);
        assert.match(app, /aria-describedby/);
        assert.match(authorization, /aria-describedby/);
        assert.match(authorization, /panel\.setAttribute\('role', 'tabpanel'\)/);
    });

    test('keeps authorization registration limits consistent with its database schema', async () => {
        const authorization = await read('public/assets/authorization.js');

        assert.match(authorization, /minLength: 3/);
        assert.match(authorization, /maxLength: 50/);
        assert.match(authorization, /maxLength: 150/);
        assert.match(authorization, /minLength: 8/);
        assert.match(authorization, /maxLength: 64/);
        assert.match(authorization, /pattern: 'customer\|admin'/);
        assert.match(authorization, /input\.minLength = field\.minLength/);
        assert.match(authorization, /input\.maxLength = field\.maxLength/);
        assert.match(authorization, /input\.pattern = field\.pattern/);
    });
});
