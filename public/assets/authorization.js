const starterAccountsExample = `function createStarterAccounts(PDO $pdo, int $userId, string $mode): void
{
    $insertAccount = $pdo->prepare(
        "INSERT INTO accounts
         (user_id, account_number, balance, type)
         VALUES (:user_id, :number, 0.00, :type)"
    );

    $insertAccount->execute([
        'user_id' => $userId,
        'number' => sprintf('LAB-CURRENT-%010d', $userId),
        'type' => 'checking',
    ]);
    $checkingId = (int) $pdo->lastInsertId();

    $insertAccount->execute([
        'user_id' => $userId,
        'number' => sprintf('LAB-SAVINGS-%010d', $userId),
        'type' => 'savings',
    ]);
    $savingsId = (int) $pdo->lastInsertId();

    $userTable = $mode === 'insecure' ? 'vuln_users' : 'users';
    $adminId = (int) $pdo->query(
        "SELECT a.id FROM accounts a
         JOIN $userTable u ON u.id = a.user_id
         WHERE u.role = 'admin' AND a.type = 'checking'
         ORDER BY a.id LIMIT 1 FOR UPDATE"
    )->fetchColumn();

    transferFunds($pdo, $adminId, $checkingId, 'Dotation initiale');
    transferFunds($pdo, $checkingId, $savingsId, 'Épargne initiale');
}

function transferFunds(
    PDO $pdo,
    int $senderId,
    int $receiverId,
    string $description
): void {
    $debit = $pdo->prepare(
        "UPDATE accounts SET balance = balance - 10000.00
         WHERE id = :id AND balance >= 10000.00"
    );
    $debit->execute(['id' => $senderId]);
    if ($debit->rowCount() !== 1) {
        throw new RuntimeException('Solde insuffisant');
    }

    $pdo->prepare(
        "UPDATE accounts SET balance = balance + 10000.00 WHERE id = :id"
    )->execute(['id' => $receiverId]);

    $pdo->prepare(
        "INSERT INTO transactions
         (sender_id, receiver_id, amount, description)
         VALUES (:sender, :receiver, 10000.00, :description)"
    )->execute([
        'sender' => $senderId,
        'receiver' => $receiverId,
        'description' => $description,
    ]);
}`;

const allowOrderByExample = `function allowOrderBy(string $value, array $allowedColumns): string
{
    if (!preg_match('/^([a-z_]+)\\s+(ASC|DESC)$/i', trim($value), $parts)) {
        throw new InvalidArgumentException('Invalid sort option');
    }
    $column = strtolower($parts[1]);
    $direction = strtoupper($parts[2]);

    if (!in_array($column, $allowedColumns, true)
        || !in_array($direction, ['ASC', 'DESC'], true)) {
        throw new InvalidArgumentException('Invalid sort option');
    }

    return "$column $direction";
}`;

const ownershipGuardExample = `$sessionUserId = $_SESSION['user_id'] ?? null;
if (!is_int($sessionUserId)
    || ($_SESSION['auth_mode'] ?? null) !== $payload['mode']) {
    http_response_code(401);
    exit;
}

$requestedUserId = filter_var(
    $payload['user_id'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);
$authenticatedUserId = $sessionUserId;

if ($requestedUserId === false) {
    http_response_code(400);
    echo json_encode([
        'error' => [
            'code' => 'INVALID_INPUT',
            'message' => 'Les données envoyées sont invalides.',
        ],
    ]);
    exit;
}

if ($requestedUserId !== $authenticatedUserId) {
    http_response_code(403);
    echo json_encode([
        'error' => [
            'code' => 'FORBIDDEN',
            'message' => "Vous n'êtes pas autorisé à consulter cette ressource.",
        ],
    ]);
    exit;
}`;

const authorizationSteps = [
    {
        action: 'register',
        endpoint: '/scenarios/authorization/register.php',
        number: '01',
        title: 'Créer un compte',
        category: 'Stockage des secrets · attribution de rôle',
        intro: "L'inscription détermine quelles données le client peut choisir et comment le secret est conservé. Une requête préparée protège les valeurs SQL, mais elle ne décide pas quels privilèges le serveur doit accepter.",
        objective:
            "Distinguer protection contre l'injection, stockage du mot de passe et contrôle serveur des attributs sensibles.",
        observation:
            'Demandez le rôle admin dans les deux modes. Comparez ensuite les colonnes password, password_hash et role.',
        fields: [
            {
                name: 'username',
                label: "Nom d'utilisateur",
                type: 'text',
                minLength: 3,
                maxLength: 50,
                pattern: '[A-Za-z0-9_]+',
            },
            { name: 'email', label: 'Adresse électronique', type: 'email', maxLength: 150 },
            {
                name: 'password',
                label: 'Mot de passe',
                type: 'text',
                value: 'Lab@123!',
                minLength: 8,
                maxLength: 64,
            },
            {
                name: 'role',
                label: 'Rôle demandé',
                type: 'text',
                value: 'admin',
                pattern: 'customer|admin',
            },
        ],
        presets: [
            { label: 'Compte client normal', values: { role: 'customer' } },
            { label: "Tentative d'élévation de privilèges", values: { role: 'admin' } },
        ],
        code: {
            insecure: `<?php
$role = $payload['role'] ?? 'customer';
$passwordHash = password_hash($payload['password'], PASSWORD_ARGON2ID);
$pdo->beginTransaction();
$pdo->exec('INSERT INTO registration_ids () VALUES ()');
$userId = (int) $pdo->lastInsertId();

$vulnerableSql = "INSERT INTO vuln_users
        (id, username, email, password, role)
        VALUES (:id, :username, :email, :password, :role)";

$statement = $pdo->prepare($vulnerableSql);
$statement->execute([
    'id' => $userId,
    'username' => $payload['username'],
    'email' => $payload['email'],
    'password' => $payload['password'],
    'role' => $role,
]);

$secureSql = "INSERT INTO users
        (id, username, email, password_hash, role)
        VALUES (:id, :username, :email, :hash, 'customer')";
$pdo->prepare($secureSql)->execute([
    'id' => $userId,
    'username' => $payload['username'],
    'email' => $payload['email'],
    'hash' => $passwordHash,
]);

createStarterAccounts($pdo, $userId, 'insecure');
$pdo->commit();

${starterAccountsExample}`,
            secure: `<?php
$passwordHash = password_hash(
    $payload['password'],
    PASSWORD_ARGON2ID
);
$pdo->beginTransaction();
$pdo->exec('INSERT INTO registration_ids () VALUES ()');
$userId = (int) $pdo->lastInsertId();

$vulnerableSql = "INSERT INTO vuln_users
        (id, username, email, password, role)
        VALUES (:id, :username, :email, :password, :role)";
$pdo->prepare($vulnerableSql)->execute([
    'id' => $userId,
    'username' => $payload['username'],
    'email' => $payload['email'],
    'password' => $payload['password'],
    'role' => $payload['role'],
]);

$secureSql = "INSERT INTO users
        (id, username, email, password_hash, role)
        VALUES (:id, :username, :email, :password_hash, 'customer')";

$statement = $pdo->prepare($secureSql);
$statement->execute([
    'id' => $userId,
    'username' => $payload['username'],
    'email' => $payload['email'],
    'password_hash' => $passwordHash,
]);

createStarterAccounts($pdo, $userId, 'secure');
$pdo->commit();

${starterAccountsExample}`,
        },
        interpretation: {
            insecure: [
                'Une inscription écrit la même identité et le même id dans les deux tables au sein d’une transaction.',
                "La requête préparée empêche ici une injection dans les valeurs. Elle ne corrige toutefois ni le stockage du mot de passe en clair ni l'acceptation directe du rôle fourni par le navigateur.",
                "L'élévation de privilèges provient d'une affectation excessive des attributs, pas d'une injection SQL.",
            ],
            secure: [
                'La même inscription crée aussi la ligne vulnérable avec cet id ; les deux modes consultent les mêmes comptes.',
                'Argon2id transforme le mot de passe avant son stockage et le serveur impose le rôle customer indépendamment de la requête du client.',
                "Le hachage reste affiché dans la trace pédagogique afin de comparer les deux modèles ; une réponse publique réelle ne devrait pas l'exposer.",
            ],
        },
    },
    {
        action: 'login',
        endpoint: '/scenarios/authorization/login.php',
        number: '02',
        title: "S'authentifier",
        category: 'Authentification · injection booléenne',
        intro: "L'authentification doit établir l'identité à partir d'un compte recherché de manière sûre, puis vérifier le secret hors de la syntaxe SQL. Concaténer les deux champs transforme leur contenu en logique de requête.",
        objective: 'Observer comment une condition booléenne peut remplacer la vérification réelle du mot de passe.',
        observation:
            'Inscrivez d’abord un utilisateur, puis connectez-vous avec le compte créé. Le compte Ahmed fournit un exemple déjà présent pour refaire la comparaison.',
        fields: [
            { name: 'username', label: "Nom d'utilisateur", type: 'text', value: 'ahmed' },
            { name: 'password', label: 'Mot de passe', type: 'text', value: 'Ahmed@123!' },
        ],
        presets: [
            {
                label: 'Compte Ahmed déjà présent',
                values: { username: 'ahmed', password: 'Ahmed@123!' },
            },
            {
                label: 'Mot de passe incorrect',
                values: { username: 'ahmed', password: 'incorrect' },
            },
            {
                label: 'Contournement booléen',
                values: { username: "admin' OR 1=1 -- ", password: 'indifférent' },
            },
        ],
        code: {
            insecure: `<?php
$_SESSION = [];
session_regenerate_id(true);
$username = $payload['username'] ?? '';
$password = $payload['password'] ?? '';

$sql = "SELECT * FROM users
        WHERE username = '$username'
        AND password = '$password'";

$user = $pdo->query($sql)->fetch(PDO::FETCH_ASSOC);

if ($user) {
    $_SESSION['user_id'] = (int) $user['id'];
} else {
    http_response_code(401);
    echo json_encode([
        'error' => [
            'code' => 'INVALID_CREDENTIALS',
            'message' => "Nom d'utilisateur ou mot de passe incorrect.",
        ],
    ]);
}`,
            secure: `<?php
$_SESSION = [];
session_regenerate_id(true);
$username = $payload['username'] ?? '';
$password = $payload['password'] ?? '';

$sql = "SELECT * FROM users WHERE username = :username";
$statement = $pdo->prepare($sql);
$statement->bindValue(':username', $username, PDO::PARAM_STR);
$statement->execute();
$user = $statement->fetch(PDO::FETCH_ASSOC);

if ($user && password_verify($password, $user['password_hash'])) {
    $_SESSION['user_id'] = (int) $user['id'];
} else {
    http_response_code(401);
    echo json_encode([
        'error' => [
            'code' => 'INVALID_CREDENTIALS',
            'message' => "Nom d'utilisateur ou mot de passe incorrect.",
        ],
    ]);
}`,
        },
        interpretation: {
            insecure: [
                'Le nom et le mot de passe deviennent une partie de la grammaire SQL. Le commentaire final neutralise la suite de la condition et la première ligne correspondante ouvre la session.',
                "Il s'agit d'un contournement d'authentification par injection SQL.",
            ],
            secure: [
                'La requête préparée recherche un compte par son nom. password_verify() contrôle ensuite le secret sans réinterpréter sa valeur comme du SQL.',
                "La session n'est créée qu'après réussite des deux opérations.",
            ],
        },
    },
    {
        action: 'users',
        endpoint: '/scenarios/authorization/users.php',
        number: '03',
        title: 'Consulter les utilisateurs',
        category: 'IDOR/BOLA · injection dans le filtre',
        intro: "Une application ne doit pas confondre l'identifiant demandé par le client avec l'identité autorisée. Même sans injection, remplacer 3 par 4 constitue déjà une tentative d'accès horizontal si le serveur l'accepte.",
        objective:
            "Séparer le contrôle d'accès défaillant d'une injection qui élargit encore le périmètre à toutes les lignes.",
        observation:
            "Testez d'abord un autre identifiant, puis une condition toujours vraie et enfin une UNION. En mode sécurisé, un autre identifiant produit un refus 403 avant toute requête SQL.",
        fields: [
            { name: 'user_id', label: 'Valeur de user_id', type: 'text', value: '2' },
            { name: 'order_by', label: 'Clause ORDER BY', type: 'text', value: 'id ASC' },
        ],
        presets: [
            { label: 'Utilisateur authentifié', values: { user_id: '2', order_by: 'id ASC' } },
            { label: 'Autre utilisateur (IDOR)', values: { user_id: '3', order_by: 'id ASC' } },
            { label: 'Condition toujours vraie', values: { user_id: '2 OR 1=1', order_by: 'id ASC' } },
            {
                label: 'UNION compatible',
                values: {
                    user_id: '-1 UNION SELECT id, username, email, password, role, created_at, updated_at FROM users',
                    order_by: 'id ASC',
                },
            },
            {
                label: 'Tri conditionnel',
                values: {
                    user_id: '2 OR 1=1',
                    order_by: "IF(role='admin', 0, id) ASC",
                },
            },
        ],
        code: {
            insecure: `<?php
$userId = $payload['user_id'] ?? '';
$orderBy = $payload['order_by'] ?? 'id ASC';

$sql = "SELECT * FROM users
        WHERE id = $userId
        ORDER BY $orderBy";

$users = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
${ownershipGuardExample}

$orderBy = allowOrderBy(
    $payload['order_by'] ?? 'id ASC',
    ['id', 'username', 'email', 'role', 'created_at', 'updated_at']
);

$sql = "SELECT * FROM users
        WHERE id = :authenticated_user_id
        ORDER BY $orderBy";

$statement = $pdo->prepare($sql);
$statement->bindValue(
    ':authenticated_user_id',
    $authenticatedUserId,
    PDO::PARAM_INT
);
$statement->execute();
$users = $statement->fetchAll(PDO::FETCH_ASSOC);

${allowOrderByExample}`,
        },
        interpretation: {
            insecure: [
                "Un identifiant différent suffit à révéler un défaut de contrôle d'accès. Une condition booléenne ou une UNION ajoute ensuite une injection SQL à cette première faiblesse.",
                'SELECT * expose volontairement toutes les colonnes de la table pédagogique, y compris password.',
            ],
            secure: [
                "Le serveur compare user_id à l'identité établie dans la session. Un autre propriétaire produit 403 Forbidden sans exécuter de requête SQL.",
                'Une valeur non entière produit 400 et le tri reste dynamique uniquement après validation par liste blanche.',
            ],
        },
    },
    {
        action: 'accounts',
        endpoint: '/scenarios/authorization/accounts.php',
        number: '04',
        title: 'Consulter les comptes',
        category: 'Contrôle de propriété · injection booléenne et UNION',
        intro: 'Un compte bancaire appartient à un utilisateur. Le filtre de propriété doit donc être construit depuis la session, pas depuis un user_id que le navigateur peut modifier librement.',
        objective: 'Vérifier que la propriété est appliquée côté serveur avant le retour des comptes.',
        observation:
            "Comparez un user_id légitime, une condition vraie et l'UNION proposée. Le mode sécurisé doit toujours rester limité aux comptes de la session.",
        fields: [
            { name: 'user_id', label: 'Valeur de user_id', type: 'text', value: '2' },
            { name: 'order_by', label: 'Clause ORDER BY', type: 'text', value: 'id ASC' },
        ],
        presets: [
            { label: "Comptes de l'utilisateur authentifié", values: { user_id: '2', order_by: 'id ASC' } },
            { label: 'Autre utilisateur (IDOR)', values: { user_id: '3', order_by: 'id ASC' } },
            { label: 'Tous les comptes', values: { user_id: '2 OR 1=1', order_by: 'id ASC' } },
            {
                label: 'UNION avec les utilisateurs',
                values: {
                    user_id: '-1 UNION SELECT id, id, username, 0.00, role, created_at, updated_at FROM users',
                    order_by: 'id ASC',
                },
            },
            {
                label: 'Tri conditionnel',
                values: { user_id: '2 OR 1=1', order_by: 'IF(balance > 100000, 0, id) ASC' },
            },
        ],
        code: {
            insecure: `<?php
$userId = $payload['user_id'] ?? '';
$orderBy = $payload['order_by'] ?? 'id ASC';

$sql = "SELECT * FROM accounts
        WHERE user_id = $userId
        ORDER BY $orderBy";

$accounts = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
${ownershipGuardExample}

$orderBy = allowOrderBy(
    $payload['order_by'] ?? 'id ASC',
    ['id', 'user_id', 'account_number', 'type', 'created_at', 'updated_at']
);

$sql = "SELECT * FROM accounts
        WHERE user_id = :authenticated_user_id
        ORDER BY $orderBy";

$statement = $pdo->prepare($sql);
$statement->bindValue(
    ':authenticated_user_id',
    $authenticatedUserId,
    PDO::PARAM_INT
);
$statement->execute();
$accounts = $statement->fetchAll(PDO::FETCH_ASSOC);

${allowOrderByExample}`,
        },
        interpretation: {
            insecure: [
                'Le filtre de propriété est contrôlé par le client. 3 OR 1=1 neutralise sa portée et retourne les comptes de tous les utilisateurs.',
                'Une UNION compatible permet en plus de mélanger le résultat attendu avec une autre table.',
            ],
            secure: [
                "L'identifiant demandé doit correspondre à celui de la session ; sinon l'API répond 403. L'identifiant autorisé est ensuite lié comme entier.",
                "La clause ORDER BY n'accepte que les colonnes et directions prévues.",
            ],
        },
    },
    {
        action: 'transactions',
        endpoint: '/scenarios/authorization/transactions.php',
        number: '05',
        title: 'Consulter les transactions',
        category: 'Autorisation relationnelle · jointure et filtrage',
        intro: "L'autorisation d'une transaction dépend ici des comptes qui y participent. La jointure établit ce lien, mais un filtre injectable peut encore supprimer la frontière construite par le modèle relationnel.",
        objective:
            "Appliquer l'identité de session à une ressource indirectement possédée et conserver un tri structurel sûr.",
        observation:
            'Utilisez le même enchaînement que pour les comptes. Observez que la correction porte sur le filtre après la jointure, pas seulement sur la table principale.',
        fields: [
            { name: 'user_id', label: 'Valeur de user_id', type: 'text', value: '2' },
            { name: 'order_by', label: 'Clause ORDER BY', type: 'text', value: 'id ASC' },
        ],
        presets: [
            {
                label: "Transactions de l'utilisateur authentifié",
                values: { user_id: '2', order_by: 'id ASC' },
            },
            { label: 'Autre utilisateur (IDOR)', values: { user_id: '3', order_by: 'id ASC' } },
            { label: 'Toutes les transactions', values: { user_id: '2 OR 1=1', order_by: 'id ASC' } },
            {
                label: 'UNION avec les utilisateurs',
                values: {
                    user_id: '-1 UNION SELECT id, id, id, 0.00, username, created_at FROM users',
                    order_by: 'id ASC',
                },
            },
            {
                label: 'Tri conditionnel',
                values: { user_id: '2 OR 1=1', order_by: 'IF(amount > 10000, 0, t.id) ASC' },
            },
        ],
        code: {
            insecure: `<?php
$userId = $payload['user_id'] ?? '';
$orderBy = $payload['order_by'] ?? 't.id ASC';

$sql = "SELECT DISTINCT t.*
        FROM transactions t
        INNER JOIN accounts a
            ON a.id = t.sender_id OR a.id = t.receiver_id
        WHERE a.user_id = $userId
        ORDER BY $orderBy";

$transactions = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
${ownershipGuardExample}

$orderBy = allowOrderBy(
    $payload['order_by'] ?? 'id ASC',
    ['id', 'sender_id', 'receiver_id', 'description', 'created_at']
);

$sql = "SELECT DISTINCT t.*
        FROM transactions t
        INNER JOIN accounts a
            ON a.id = t.sender_id OR a.id = t.receiver_id
        WHERE a.user_id = :authenticated_user_id
        ORDER BY t.$orderBy";

$statement = $pdo->prepare($sql);
$statement->bindValue(
    ':authenticated_user_id',
    $authenticatedUserId,
    PDO::PARAM_INT
);
$statement->execute();
$transactions = $statement->fetchAll(PDO::FETCH_ASSOC);

${allowOrderByExample}`,
        },
        interpretation: {
            insecure: [
                'La jointure décrit correctement la relation, mais le filtre concaténé reste contrôlé par le navigateur. Une condition vraie étend donc le résultat à toutes les transactions.',
                "Le défaut combine contrôle d'accès cassé et injection SQL sur une ressource indirectement possédée.",
            ],
            secure: [
                "Un user_id différent de la session produit 403 avant la jointure. L'identifiant autorisé est ensuite lié comme PDO::PARAM_INT.",
                "Le tri passe par une liste blanche et la politique reste valide même lorsque la ressource n'a pas directement de colonne user_id.",
            ],
        },
    },
];

window.SQLI_LAB_EXTRA_SCENARIOS = [
    {
        id: 'authorization',
        navLabel: 'Autorisation',
        title: "De l'inscription au contrôle d'accès",
        endpoint: '/scenarios/authorization/register.php',
        customView: true,
        summary: "Créer un compte, s'authentifier, puis contrôler l'accès aux utilisateurs, comptes et transactions.",
        steps: authorizationSteps,
    },
];

window.SQLI_LAB_AUTHORIZATION_UI = (() => {
    const state = {
        mode: 'insecure',
        authenticated: false,
        user: null,
        sessionMessage: '',
        sessionUncertain: false,
        modeSwitchPending: false,
        logoutPending: false,
        pendingSteps: new Set(),
        sessionRevision: 0,
        initialized: false,
    };

    const logoutEndpoint = '/scenarios/authorization/logout.php';
    const statusEndpoint = '/scenarios/authorization/status.php';
    const stepRequestIds = new WeakMap();

    function courseElement() {
        return document.querySelector('#authorization-course');
    }

    function uniqueAccount() {
        const suffix = Date.now().toString(36).slice(-6);
        return {
            username: `lab_user_${suffix}`,
            email: `lab.${suffix}@example.com`,
            password: 'Lab@123!',
            role: 'admin',
        };
    }

    function createCourse() {
        const course = courseElement();
        if (!course || state.initialized) return;

        course.innerHTML = `
            <header class="lesson-header authorization-header">
                <p class="lesson-kicker">Module 08 · Autorisation</p>
                <h1>De l'inscription au contrôle d'accès</h1>
                <p class="lesson-intro">
                    Ce scénario suit une identité sur tout son cycle : création du compte, authentification,
                    puis consultation de ressources personnelles. Chaque étape possède son propre code,
                    ses entrées et ses traces d'exécution.
                </p>
                <p class="lesson-detail">
                    Le parcours distingue cinq problèmes souvent confondus : stockage du secret, affectation
                    excessive du rôle, injection dans l'authentification, accès direct à un objet et injection
                    dans un filtre d'autorisation. La base utilisée ici est séparée de celle des sept premiers modules.
                </p>
                <p class="learning-objective">
                    <strong>Objectif d'apprentissage :</strong>
                    <span>relier l'identité authentifiée à chaque décision d'accès sans faire confiance aux identifiants fournis par le navigateur.</span>
                </p>
                <div class="authorization-mode-bar">
                    <div>
                        <span class="mode-summary">Mode actif</span>
                        <strong id="authorization-mode-name">Vulnérable</strong>
                    </div>
                    <div class="mode-control">
                        <span class="authorization-vulnerable-label is-active">Vulnérable</span>
                        <button class="mode-switch authorization-mode-switch" type="button" role="switch" aria-checked="false" aria-label="Basculer entre les modes vulnérable et sécurisé">
                            <span class="switch-thumb"></span>
                        </button>
                        <span class="authorization-secure-label">Sécurisé</span>
                    </div>
                </div>
                <div class="session-context" id="authorization-session" role="status">
                    <div>
                        <span>Session</span>
                        <strong>Aucun utilisateur authentifié</strong>
                    </div>
                    <button type="button" class="secondary-button" id="authorization-logout" hidden>Se déconnecter</button>
                </div>
            </header>
            <nav class="authorization-step-nav" aria-label="Étapes du scénario d'autorisation">
                ${authorizationSteps
                    .map(
                        (step) =>
                            `<button type="button" data-step-target="authorization-step-${step.action}">${step.number}. ${step.title}</button>`,
                    )
                    .join('')}
            </nav>
            <div class="authorization-steps" id="authorization-steps"></div>
        `;

        const container = course.querySelector('#authorization-steps');
        authorizationSteps.forEach((step) => container.append(createStep(step)));
        bindCourseEvents(course);
        state.initialized = true;
        resetRegistrationFields();
        renderMode();
        renderSession();
    }

    function createStep(step) {
        const wrapper = document.createElement('section');
        wrapper.className = 'authorization-step';
        wrapper.dataset.action = step.action;
        wrapper.id = `authorization-step-${step.action}`;
        wrapper.innerHTML = `
            <header class="step-header">
                <span class="step-number">${step.number}</span>
                <div>
                    <p class="step-category">${step.category}</p>
                    <h2>${step.title}</h2>
                    <p>${step.intro}</p>
                </div>
            </header>
            <div class="step-learning">
                <p><strong>Objectif</strong>${step.objective}</p>
                <p><strong>À observer</strong>${step.observation}</p>
            </div>
            <div class="mobile-panel-tabs" role="tablist" aria-label="Zone affichée sur mobile">
                <button id="authorization-${step.action}-code-tab" type="button" role="tab" aria-selected="true" data-mobile-panel="code">Code</button>
                <button id="authorization-${step.action}-input-tab" type="button" role="tab" aria-selected="false" tabindex="-1" data-mobile-panel="input">Entrées</button>
                <button id="authorization-${step.action}-output-tab" type="button" role="tab" aria-selected="false" tabindex="-1" data-mobile-panel="output">Résultat</button>
            </div>
            <div class="lab authorization-lab" data-mobile-active="code">
                <section class="code-panel">
                    <div class="panel-heading code-heading">
                        <h3>Exemple PHP</h3>
                    </div>
                    <div class="code-viewport" tabindex="0" aria-label="Code de démonstration">
                        <ol class="code-lines"></ol>
                    </div>
                </section>
                <section class="interaction-panel">
                    <section class="input-section">
                        <div class="panel-heading"><h3>Entrées</h3></div>
                        <form data-action="${step.action}" novalidate>
                            <div class="preset-field">
                                <label for="preset-${step.action}">Exemple d'entrée</label>
                                <select id="preset-${step.action}" data-preset>
                                    <option value="">Saisie libre</option>
                                    ${step.presets.map((preset, index) => `<option value="${index}">${preset.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-fields"></div>
                            <p class="form-hint" data-auth-required hidden>Authentifiez-vous dans ce mode avant d'exécuter cette consultation.</p>
                            <p class="form-error" id="authorization-${step.action}-form-error" role="alert"></p>
                            <div class="form-actions">
                                <button class="reset-button" type="button" data-reset>Réinitialiser les champs</button>
                                <button class="execute-button" type="submit">Exécuter</button>
                            </div>
                        </form>
                    </section>
                    <section class="output-section" aria-live="polite" aria-busy="false">
                        <div class="panel-heading output-heading">
                            <h3>Résultat</h3>
                            <div class="output-tools">
                                <div class="output-tabs" role="tablist" aria-label="Format du résultat">
                                    <button class="output-tab is-active" type="button" role="tab" aria-selected="true" data-view="sql">Résultat SQL</button>
                                    <button class="output-tab" type="button" role="tab" aria-selected="false" tabindex="-1" data-view="json">Réponse JSON</button>
                                </div>
                            </div>
                        </div>
                        <div class="output-placeholder">Exécutez cette étape pour afficher ses traces.</div>
                        <div class="output-content" hidden>
                            <dl class="execution-details">
                                <div><dt>Requête exécutée</dt><dd><code data-output="query"></code></dd></div>
                                <div><dt>Paramètres liés</dt><dd><code data-output="parameters"></code></dd></div>
                                <div><dt>Durée d'exécution</dt><dd data-output="duration"></dd></div>
                                <div><dt>Réponse HTTP</dt><dd data-output="http"></dd></div>
                                <div><dt>Exécution SQL</dt><dd data-output="sql-status"></dd></div>
                                <div><dt>Résultat applicatif</dt><dd data-output="business"></dd></div>
                            </dl>
                            <div class="result-region" role="tabpanel" data-result="sql"></div>
                            <div class="result-region" role="tabpanel" data-result="json" hidden></div>
                        </div>
                    </section>
                </section>
            </div>
            <section class="interpretation step-interpretation">
                <h3>Interprétation du mode <span data-interpretation-mode>vulnérable</span></h3>
                <div data-interpretation></div>
            </section>
        `;

        const panelIds = {
            code: `authorization-${step.action}-code-panel`,
            input: `authorization-${step.action}-input-panel`,
            output: `authorization-${step.action}-output-panel`,
        };
        Object.entries(panelIds).forEach(([name, id]) => {
            const panel = wrapper.querySelector(`.${name === 'code' ? 'code-panel' : `${name}-section`}`);
            const tab = wrapper.querySelector(`[data-mobile-panel="${name}"]`);
            panel.id = id;
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-labelledby', tab.id);
            tab.setAttribute('aria-controls', id);
        });

        ['sql', 'json'].forEach((view) => {
            const tab = wrapper.querySelector(`[data-view="${view}"]`);
            const panel = wrapper.querySelector(`[data-result="${view}"]`);
            tab.id = `authorization-${step.action}-${view}-tab`;
            panel.id = `authorization-${step.action}-${view}-panel`;
            tab.setAttribute('aria-controls', panel.id);
            panel.setAttribute('aria-labelledby', tab.id);
        });

        renderStepFields(wrapper, step);
        return wrapper;
    }

    function renderStepFields(wrapper, step) {
        const fields = wrapper.querySelector('.form-fields');
        step.fields.forEach((field) => {
            const group = document.createElement('div');
            const label = document.createElement('label');
            const input = document.createElement('input');
            const id = `${step.action}-${field.name}`;

            group.className = 'field-group';
            label.htmlFor = id;
            label.textContent = field.label;
            input.id = id;
            input.name = field.name;
            input.type = field.type;
            input.value = field.value ?? '';
            input.required = true;
            input.autocomplete = 'off';
            if (field.minLength) input.minLength = field.minLength;
            if (field.maxLength) input.maxLength = field.maxLength;
            if (field.pattern) input.pattern = field.pattern;
            input.setAttribute('aria-describedby', `authorization-${step.action}-form-error`);
            group.append(label, input);
            fields.append(group);
        });
    }

    function bindCourseEvents(course) {
        course.addEventListener('click', async (event) => {
            const stepLink = event.target.closest('[data-step-target]');
            if (stepLink) {
                document.querySelector(`#${stepLink.dataset.stepTarget}`)?.scrollIntoView({ block: 'start' });
                return;
            }

            const modeSwitch = event.target.closest('.authorization-mode-switch');
            if (modeSwitch) {
                await switchMode();
                return;
            }

            const reset = event.target.closest('[data-reset]');
            if (reset) {
                resetStep(reset.closest('.authorization-step'));
                return;
            }

            const tab = event.target.closest('[data-view]');
            if (tab) {
                selectOutputView(tab.closest('.authorization-step'), tab.dataset.view);
                return;
            }

            const mobileTab = event.target.closest('[data-mobile-panel]');
            if (mobileTab) {
                selectMobilePanel(mobileTab.closest('.authorization-step'), mobileTab.dataset.mobilePanel);
            }

            if (event.target.closest('#authorization-logout')) await logout();
        });

        course.addEventListener('change', (event) => {
            const select = event.target.closest('[data-preset]');
            if (select) applyPreset(select.closest('.authorization-step'), select.value);
        });

        course.addEventListener('submit', (event) => {
            const form = event.target.closest('form[data-action]');
            if (!form) return;
            event.preventDefault();
            const wrapper = form.closest('.authorization-step');
            const pending = executeStep(wrapper);
            state.pendingSteps.add(pending);
            void pending.finally(() => {
                state.pendingSteps.delete(pending);
                if (wrapper.dataset.needsSessionSync === 'true') {
                    delete wrapper.dataset.needsSessionSync;
                    void syncSession();
                }
            });
        });

        course.addEventListener('keydown', (event) => {
            const tab = event.target.closest('[role="tab"]');
            if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            const tabList = tab.closest('[role="tablist"]');
            const tabs = [...tabList.querySelectorAll('[role="tab"]')];
            const current = tabs.indexOf(tab);
            let next = current;
            if (event.key === 'Home') next = 0;
            if (event.key === 'End') next = tabs.length - 1;
            if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
            if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
            event.preventDefault();
            event.stopPropagation();
            tabs[next].click();
            tabs[next].focus();
        });
    }

    async function switchMode() {
        if (state.modeSwitchPending || state.logoutPending) return;
        state.sessionRevision += 1;
        state.modeSwitchPending = true;
        await Promise.allSettled([...state.pendingSteps]);

        const previousMode = state.mode;
        state.mode = state.mode === 'insecure' ? 'secure' : 'insecure';
        state.authenticated = false;
        state.user = null;
        state.sessionUncertain = true;
        state.sessionMessage = 'Fermeture de la session précédente en cours…';
        renderMode();
        renderSession();
        clearAllOutputs();

        const closed = await requestLogout(previousMode);
        state.modeSwitchPending = false;
        if (closed) {
            markSessionClosed(
                `Mode modifié : reconnectez-vous en mode ${state.mode === 'secure' ? 'sécurisé' : 'vulnérable'}.`,
            );
        } else {
            markSessionUncertain('Mode modifié, mais la déconnexion précédente reste à confirmer.');
        }
    }

    function renderMode() {
        const course = courseElement();
        if (!course) return;
        const secure = state.mode === 'secure';
        course.querySelector('#authorization-mode-name').textContent = secure ? 'Sécurisé' : 'Vulnérable';

        course.querySelectorAll('.authorization-mode-switch').forEach((control) => {
            control.classList.toggle('is-secure', secure);
            control.setAttribute('aria-checked', String(secure));
        });
        course.querySelectorAll('.authorization-vulnerable-label').forEach((label) => {
            label.classList.toggle('is-active', !secure);
        });
        course.querySelectorAll('.authorization-secure-label').forEach((label) => {
            label.classList.toggle('is-active', secure);
        });

        authorizationSteps.forEach((step) => {
            const wrapper = course.querySelector(`[data-action="${step.action}"]`);
            renderCode(wrapper.querySelector('.code-lines'), step.code[state.mode]);
            wrapper.querySelector('[data-interpretation-mode]').textContent = secure ? 'sécurisé' : 'vulnérable';
            const interpretation = wrapper.querySelector('[data-interpretation]');
            interpretation.replaceChildren();
            step.interpretation[state.mode].forEach((paragraph) => {
                const text = document.createElement('p');
                text.textContent = paragraph;
                interpretation.append(text);
            });
        });

        updateConsultationAvailability();
    }

    function renderCode(container, source) {
        container.replaceChildren();
        source.split('\n').forEach((line) => {
            const item = document.createElement('li');
            highlightLine(item, line.replaceAll('\t', '    '));
            container.append(item);
        });
    }

    function highlightLine(container, line) {
        const pattern =
            /(\/\/.*$|<\?php|'(?:\\'|[^'])*'|"(?:\\"|[^"])*"|\$[A-Za-z_]\w*|\b(?:if|else|return|new|throw|true|false|null|use)\b|\b(?:PDO|PDO::PARAM_INT|PDO::PARAM_STR|PASSWORD_ARGON2ID)\b|\b\d+(?:\.\d+)?\b|===|!==|=>|->|::|\?\?|[=<>])/g;
        let cursor = 0;
        for (const match of line.matchAll(pattern)) {
            const index = match.index ?? 0;
            container.append(document.createTextNode(line.slice(cursor, index)));
            const token = document.createElement('span');
            token.className = tokenClass(match[0]);
            token.textContent = match[0];
            container.append(token);
            cursor = index + match[0].length;
        }
        container.append(document.createTextNode(line.slice(cursor) || (line === '' ? ' ' : '')));
    }

    function tokenClass(value) {
        if (value.startsWith('//')) return 'token-comment';
        if (value.startsWith("'") || value.startsWith('"')) return 'token-string';
        if (value.startsWith('$')) return 'token-variable';
        if (/^(?:if|else|return|new|throw|true|false|null|use|<\?php)$/.test(value)) return 'token-keyword';
        if (/^(?:PDO|PDO::PARAM_INT|PDO::PARAM_STR|PASSWORD_ARGON2ID)$/.test(value)) return 'token-type';
        if (/^\d/.test(value)) return 'token-number';
        return 'token-operator';
    }

    function resetRegistrationFields() {
        const wrapper = courseElement()?.querySelector('[data-action="register"]');
        if (!wrapper) return;
        const values = uniqueAccount();
        setFields(wrapper, values);
        wrapper.querySelector('[data-preset]').value = '';
        setStepFieldsLocked(wrapper, false);
    }

    function resetStep(wrapper) {
        if (
            wrapper.dataset.action === 'login' &&
            wrapper.querySelector('.output-section').getAttribute('aria-busy') === 'true'
        ) {
            wrapper.dataset.needsSessionSync = 'true';
        }
        stepRequestIds.set(wrapper, (stepRequestIds.get(wrapper) ?? 0) + 1);
        const step = stepFor(wrapper);
        if (step.action === 'register') resetRegistrationFields();
        else {
            const values = Object.fromEntries(step.fields.map((field) => [field.name, field.value ?? '']));
            if (['users', 'accounts', 'transactions'].includes(step.action) && state.user?.id) {
                values.user_id = String(state.user.id);
            }
            setFields(wrapper, values);
        }
        wrapper.querySelector('[data-preset]').value = '';
        setStepFieldsLocked(wrapper, false);
        wrapper.querySelector('.form-error').textContent = '';
        clearOutput(wrapper);
        wrapper.querySelector('input')?.focus();
    }

    function applyPreset(wrapper, index) {
        if (index === '') {
            setStepFieldsLocked(wrapper, false);
            return;
        }
        const step = stepFor(wrapper);
        const values = { ...step.presets[Number(index)].values };
        if (Number(index) === 0 && ['users', 'accounts', 'transactions'].includes(step.action) && state.user?.id) {
            values.user_id = String(state.user.id);
        }
        setFields(wrapper, values);
        setStepFieldsLocked(wrapper, true);
    }

    function setStepFieldsLocked(wrapper, locked) {
        wrapper.querySelectorAll('.form-fields input').forEach((field) => {
            field.readOnly = locked;
            field.classList.toggle('is-preset-locked', locked);
            field.setAttribute('aria-readonly', String(locked));
        });
    }

    function setFields(wrapper, values) {
        Object.entries(values).forEach(([name, value]) => {
            const input = wrapper.querySelector(`[name="${name}"]`);
            if (input) input.value = value;
        });
    }

    function stepFor(wrapper) {
        return authorizationSteps.find((step) => step.action === wrapper.dataset.action);
    }

    async function executeStep(wrapper) {
        const form = wrapper.querySelector('form');
        const action = form.dataset.action;
        const submit = form.querySelector('[type="submit"]');
        const reset = form.querySelector('[data-reset]');
        const error = form.querySelector('.form-error');

        if (state.modeSwitchPending || state.logoutPending) {
            error.textContent = 'Patientez pendant la mise à jour de la session.';
            return;
        }

        if (['users', 'accounts', 'transactions'].includes(action) && !state.authenticated) {
            error.textContent = 'Authentifiez-vous dans le mode actif avant cette consultation.';
            return;
        }

        if (!form.checkValidity()) {
            error.textContent = 'Vérifiez la valeur et le format de chaque champ.';
            form.reportValidity();
            return;
        }

        const values = Object.fromEntries(new FormData(form).entries());
        const payload = { mode: state.mode, ...values };
        const requestId = (stepRequestIds.get(wrapper) ?? 0) + 1;
        stepRequestIds.set(wrapper, requestId);
        if (action === 'login') state.sessionRevision += 1;
        error.textContent = '';
        submit.disabled = true;
        if (action === 'register') reset.disabled = true;
        submit.textContent = 'Exécution.';
        wrapper.querySelector('.output-section').setAttribute('aria-busy', 'true');
        const startedAt = performance.now();

        try {
            const step = authorizationSteps.find((item) => item.action === action);
            const response = await fetch(step.endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const text = await response.text();
            const data = text === '' ? null : JSON.parse(text);
            if (stepRequestIds.get(wrapper) !== requestId) return;
            renderOutput(wrapper, data, response.status, performance.now() - startedAt);

            if (response.status === 401 && ['users', 'accounts', 'transactions'].includes(action)) {
                markSessionUncertain('Consultation refusée. Reconnectez-vous ou fermez la session.');
            }

            if (action === 'register' && response.ok && data?.data?.[0]) {
                const login = courseElement().querySelector('[data-action="login"]');
                setFields(login, { username: values.username, password: values.password });
            }

            if (action === 'login') {
                if (response.ok && data?.outcome?.success && data?.data?.[0]) {
                    state.authenticated = true;
                    state.user = data.data[0];
                    state.sessionMessage = '';
                    state.sessionUncertain = false;
                    courseElement()
                        .querySelectorAll(
                            '[data-action="users"], [data-action="accounts"], [data-action="transactions"]',
                        )
                        .forEach((consultation) => setFields(consultation, { user_id: String(state.user.id) }));
                    renderSession();
                } else {
                    markSessionClosed("L'authentification a échoué.");
                }
            }
        } catch (requestError) {
            if (stepRequestIds.get(wrapper) !== requestId) return;
            if (action === 'login') {
                markSessionUncertain('Connexion non confirmée. Réessayez ou fermez la session.');
            }
            renderNetworkError(wrapper, requestError);
        } finally {
            submit.disabled = false;
            reset.disabled = false;
            submit.textContent = 'Exécuter';
            wrapper.querySelector('.output-section').setAttribute('aria-busy', 'false');
        }
    }

    function renderOutput(wrapper, data, status, clientDuration) {
        const action = wrapper.dataset.action;
        const execution = data?.execution;
        const duration = execution?.duration_ms ?? Math.round(clientDuration * 1000) / 1000;
        const clientJson = clientResponse(action, data, status);

        wrapper.querySelector('.output-placeholder').hidden = true;
        wrapper.querySelector('.output-content').hidden = false;
        wrapper.querySelector('[data-output="query"]').textContent = formatSql(execution?.query);
        wrapper.querySelector('[data-output="parameters"]').textContent = formatParameters(execution?.parameters);
        setMetric(
            wrapper.querySelector('[data-output="duration"]'),
            `${duration.toFixed(3)} ms`,
            durationTone(duration),
        );
        setMetric(
            wrapper.querySelector('[data-output="http"]'),
            `${status} ${httpStatusLabel(status)}`,
            status >= 400 ? 'error' : 'success',
        );

        const sqlSuccess = execution?.success ?? data?.success ?? false;
        setMetric(
            wrapper.querySelector('[data-output="sql-status"]'),
            execution === null ? 'Non exécutée' : sqlSuccess ? 'Réussie' : 'échec',
            execution === null ? 'muted' : sqlSuccess ? 'success' : 'error',
        );
        const businessSuccess = data?.outcome?.success ?? (status < 400 && data?.success);
        setMetric(
            wrapper.querySelector('[data-output="business"]'),
            businessLabel(action, data, businessSuccess),
            businessSuccess ? 'success' : 'error',
        );

        renderTable(wrapper.querySelector('[data-result="sql"]'), data, clientJson);
        renderJson(wrapper.querySelector('[data-result="json"]'), clientJson);
        selectOutputView(wrapper, 'sql');
    }

    function renderTable(container, data, clientJson) {
        container.replaceChildren();
        const rows = Array.isArray(data?.data) ? data.data : [];

        if (!data?.success || rows.length === 0) {
            const empty = document.createElement('div');
            empty.className = `empty-result ${data?.success ? '' : 'is-error'}`.trim();
            const title = document.createElement('strong');
            const text = document.createElement('p');
            title.textContent = data?.success ? 'Aucune ligne SQL à afficher' : 'Aucun résultat SQL disponible';
            text.textContent = clientJson?.error?.message ?? "L'exécution n'a retourné aucune ligne.";
            empty.append(title, text);
            container.append(empty);
            return;
        }

        const title = document.createElement('p');
        title.className = 'result-title';
        title.textContent = `Résultat SQL · ${rows.length} ligne${rows.length > 1 ? 's' : ''}`;
        const viewport = document.createElement('div');
        viewport.className = 'table-viewport';
        const table = document.createElement('table');
        table.className = 'result-table';
        const caption = document.createElement('caption');
        caption.className = 'visually-hidden';
        caption.textContent = `Résultat SQL contenant ${rows.length} ligne${rows.length > 1 ? 's' : ''}`;
        const head = document.createElement('thead');
        const headerRow = document.createElement('tr');
        const body = document.createElement('tbody');
        const columns = Object.keys(rows[0]);

        columns.forEach((column) => {
            const cell = document.createElement('th');
            cell.scope = 'col';
            cell.textContent = column;
            headerRow.append(cell);
        });
        rows.forEach((row) => {
            const tableRow = document.createElement('tr');
            columns.forEach((column) => {
                const cell = document.createElement('td');
                const value = String(row[column] ?? 'NULL');
                const content = document.createElement('span');
                content.className = value.length > 32 ? 'cell-value is-long' : 'cell-value';
                content.textContent = value;
                content.title = value;
                cell.append(content);
                tableRow.append(cell);
            });
            body.append(tableRow);
        });

        head.append(headerRow);
        table.append(caption, head, body);
        viewport.append(table);
        container.append(title, viewport);
    }

    function renderJson(container, data) {
        container.replaceChildren();
        const title = document.createElement('p');
        const note = document.createElement('p');
        const output = document.createElement('pre');
        title.className = 'result-title';
        title.textContent = 'Réponse client du laboratoire';
        note.className = 'lab-disclosure-note';
        note.textContent =
            'Les colonnes sensibles restent visibles ici pour les besoins de la comparaison pédagogique.';
        output.className = 'json-output';
        output.tabIndex = 0;
        output.textContent = JSON.stringify(data, null, 2);
        container.append(title, note, output);
    }

    function clientResponse(action, data, status) {
        if (status >= 400 || !data?.outcome?.success) {
            return {
                error: {
                    code: data?.error?.code ?? data?.outcome?.code ?? 'REQUEST_FAILED',
                    message: publicErrorMessage(data?.error?.code, status),
                },
            };
        }

        const keys = {
            register: 'user',
            login: 'user',
            users: 'users',
            accounts: 'accounts',
            transactions: 'transactions',
        };
        return {
            [keys[action]]: action === 'register' || action === 'login' ? (data.data?.[0] ?? null) : (data.data ?? []),
        };
    }

    function publicErrorMessage(code, status) {
        const messages = {
            INVALID_CREDENTIALS: "Nom d'utilisateur ou mot de passe incorrect.",
            AUTHENTICATION_REQUIRED: 'Une authentification est requise dans le mode actif.',
            FORBIDDEN: "Vous n'êtes pas autorisé à consulter les ressources de cet utilisateur.",
            USERNAME_TAKEN: "Ce nom d'utilisateur existe déjà.",
            EMAIL_TAKEN: 'Cette adresse e-mail existe déjà.',
            ACCOUNT_EXISTS: 'Ce compte existe déjà.',
            INVALID_INPUT: 'Les données envoyées sont invalides.',
            SQL_ERROR: "L'exécution SQL a échoué.",
        };
        return messages[code] ?? (status >= 500 ? 'Une erreur interne est survenue.' : 'La requête a été refusée.');
    }

    function businessLabel(action, data, success) {
        if (!success) return data?.outcome?.code ?? data?.error?.code ?? 'échec';
        if (action === 'register') return 'Compte créé';
        if (action === 'login') return 'Authentifié';
        const count = Array.isArray(data?.data) ? data.data.length : 0;
        return `${count} ligne${count > 1 ? 's' : ''}`;
    }

    function setMetric(element, label, tone) {
        element.textContent = label;
        element.className = `metric metric-${tone}`;
    }

    function durationTone(duration) {
        if (duration >= 1000) return 'error';
        if (duration >= 100) return 'warning';
        return 'success';
    }

    function formatSql(query) {
        if (typeof query !== 'string' || query.trim() === '') return 'Aucune requête exécutée';
        return query
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .join('\n');
    }

    function formatParameters(parameters) {
        return Array.isArray(parameters) && parameters.length > 0 ? JSON.stringify(parameters) : 'Aucun';
    }

    function httpStatusLabel(status) {
        return (
            {
                200: 'OK',
                201: 'Created',
                400: 'Bad Request',
                401: 'Unauthorized',
                403: 'Forbidden',
                404: 'Not Found',
                405: 'Method Not Allowed',
                409: 'Conflict',
                500: 'Internal Server Error',
            }[status] ?? ''
        );
    }

    function selectOutputView(wrapper, view) {
        wrapper.querySelectorAll('[data-view]').forEach((tab) => {
            const active = tab.dataset.view === view;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
        });
        wrapper.querySelector('[data-result="sql"]').hidden = view !== 'sql';
        wrapper.querySelector('[data-result="json"]').hidden = view !== 'json';
    }

    function selectMobilePanel(wrapper, panel) {
        const lab = wrapper.querySelector('.authorization-lab');
        lab.dataset.mobileActive = panel;
        wrapper.querySelectorAll('[data-mobile-panel]').forEach((tab) => {
            const active = tab.dataset.mobilePanel === panel;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
        });
    }

    function clearOutput(wrapper) {
        wrapper.querySelector('.output-placeholder').hidden = false;
        wrapper.querySelector('.output-content').hidden = true;
        wrapper.querySelector('[data-result="sql"]').replaceChildren();
        wrapper.querySelector('[data-result="json"]').replaceChildren();
    }

    function clearAllOutputs() {
        courseElement()?.querySelectorAll('.authorization-step').forEach(clearOutput);
    }

    function renderNetworkError(wrapper, error) {
        renderOutput(
            wrapper,
            {
                success: false,
                execution: null,
                outcome: { success: false, code: 'NETWORK_ERROR' },
                error: {
                    code: 'NETWORK_ERROR',
                    message: error instanceof Error ? error.message : 'Connexion impossible',
                },
            },
            503,
            0,
        );
        selectOutputView(wrapper, 'json');
    }

    function renderSession() {
        const container = courseElement()?.querySelector('#authorization-session');
        if (!container) return;
        const title = container.querySelector('strong');
        const label = container.querySelector('span');
        const logoutButton = container.querySelector('#authorization-logout');

        if (state.sessionUncertain) {
            label.textContent = 'Session à vérifier';
            title.textContent = state.sessionMessage;
            logoutButton.textContent = 'Réessayer la déconnexion';
            logoutButton.hidden = false;
        } else if (state.authenticated && state.user) {
            label.textContent = 'Session active';
            title.textContent = `${state.user.username} · ${state.user.role} · mode ${state.mode === 'secure' ? 'sécurisé' : 'vulnérable'}`;
            logoutButton.textContent = 'Se déconnecter';
            logoutButton.hidden = false;
        } else {
            label.textContent = state.sessionMessage ? 'Session à renouveler' : 'Session';
            title.textContent = state.sessionMessage || 'Aucun utilisateur authentifié';
            logoutButton.textContent = 'Se déconnecter';
            logoutButton.hidden = true;
        }
        logoutButton.disabled = state.logoutPending || state.modeSwitchPending;
        updateConsultationAvailability();
    }

    function markSessionClosed(message) {
        state.authenticated = false;
        state.user = null;
        state.sessionUncertain = false;
        state.sessionMessage = message;
        renderSession();
    }

    function markSessionUncertain(message) {
        state.authenticated = false;
        state.user = null;
        state.sessionUncertain = true;
        state.sessionMessage = message;
        renderSession();
    }

    function updateConsultationAvailability() {
        courseElement()
            ?.querySelectorAll('[data-action="users"], [data-action="accounts"], [data-action="transactions"]')
            .forEach((wrapper) => {
                wrapper.querySelector('[data-auth-required]').hidden = state.authenticated;
                wrapper.querySelector('.execute-button').disabled =
                    !state.authenticated || state.logoutPending || state.modeSwitchPending;
            });
    }

    async function requestLogout(mode) {
        try {
            const response = await fetch(logoutEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode }),
            });
            const data = await response.json();
            return response.ok && data?.outcome?.code === 'SIGNED_OUT';
        } catch {
            return false;
        }
    }

    async function logout() {
        if (state.logoutPending || state.modeSwitchPending) return;
        state.sessionRevision += 1;
        state.logoutPending = true;
        renderSession();
        await Promise.allSettled([...state.pendingSteps]);
        const closed = await requestLogout(state.mode);
        state.logoutPending = false;
        if (closed) {
            markSessionClosed('Session fermée. Authentifiez-vous pour reprendre les consultations.');
        } else {
            markSessionUncertain('Déconnexion non confirmée. Réessayez dès que le service répond.');
        }
    }

    function show() {
        createCourse();
        const course = courseElement();
        document.querySelector('#home-view').hidden = true;
        document.querySelector('#lesson').hidden = true;
        course.hidden = false;
        renderMode();
        renderSession();
        void syncSession();
    }

    function hide() {
        const course = courseElement();
        if (course) course.hidden = true;
    }

    async function syncSession() {
        if (!state.initialized || state.modeSwitchPending || state.logoutPending || state.pendingSteps.size > 0) return;
        const revision = ++state.sessionRevision;

        try {
            const response = await fetch(statusEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: state.mode }),
            });
            const data = await response.json();
            if (revision !== state.sessionRevision) return;
            if (!response.ok || !data?.outcome?.success) {
                markSessionUncertain('État de session indisponible. Reconnectez-vous ou fermez la session.');
                return;
            }

            if (data.data?.authenticated && data.data.user && ['insecure', 'secure'].includes(data.data.mode)) {
                if (state.mode !== data.data.mode || state.user?.id !== data.data.user.id) clearAllOutputs();
                state.mode = data.data.mode;
                state.authenticated = true;
                state.user = data.data.user;
                state.sessionUncertain = false;
                state.sessionMessage = '';
                renderMode();
                renderSession();
                courseElement()
                    .querySelectorAll('[data-action="users"], [data-action="accounts"], [data-action="transactions"]')
                    .forEach((consultation) => setFields(consultation, { user_id: String(state.user.id) }));
            } else {
                if (state.authenticated) clearAllOutputs();
                markSessionClosed('Aucun utilisateur authentifié.');
            }
        } catch {
            if (revision === state.sessionRevision) {
                markSessionUncertain('État de session indisponible. Reconnectez-vous ou fermez la session.');
            }
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !courseElement()?.hidden) void syncSession();
    });
    window.addEventListener('focus', () => {
        if (!courseElement()?.hidden) void syncSession();
    });

    return { show, hide };
})();
