const scenarios = [
    {
        id: 'auth',
        navLabel: 'Authentification',
        title: "Contournement d'authentification",
        endpoint: '/scenarios/auth.php',
        summary:
            "Observer comment une condition injectée peut transformer un contrôle d'identité en requête toujours vraie.",
        intro: "Une authentification ne consiste pas seulement à retrouver un utilisateur. Elle doit aussi vérifier que le secret fourni correspond au hachage enregistré. Dans la version vulnérable, le nom d'utilisateur et le mot de passe sont insérés dans la requête : la saisie peut alors modifier la condition WHERE au lieu d'être comparée comme une donnée.",
        detail: "Le point important est la séparation des responsabilités. La base sélectionne le compte à partir d'un identifiant paramétré ; PHP vérifie ensuite le mot de passe avec password_verify(). Ainsi, le secret en clair ne devient jamais une partie du langage SQL.",
        objective:
            'expliquer pourquoi une requête préparée ne suffit pas à elle seule à concevoir une authentification correcte, puis distinguer la recherche du compte et la vérification du mot de passe.',
        observation:
            'À observer — conservez exactement la même charge utile en changeant de mode. Comparez la requête, les paramètres, le statut HTTP et la valeur authenticated dans la réponse JSON.',
        fields: [
            { name: 'username', label: "Nom d'utilisateur", type: 'text', value: 'admin' },
            { name: 'password', label: 'Mot de passe', type: 'text', value: "' OR 1=1 -- " },
        ],
        code: {
            insecure: `<?php
$payload = json_decode(
    file_get_contents('php://input'),
    true,
    512,
    JSON_THROW_ON_ERROR
);

$username = $payload['username'] ?? '';
$password = $payload['password'] ?? '';

$sql = "SELECT id, username, email, password, role
        FROM users
        WHERE username = '$username'
        AND password = '$password'";

$statement = $pdo->query($sql);
$user = $statement->fetch(PDO::FETCH_ASSOC);`,
            secure: `<?php
$payload = json_decode(
    file_get_contents('php://input'),
    true,
    512,
    JSON_THROW_ON_ERROR
);

$username = $payload['username'] ?? '';
$password = $payload['password'] ?? '';

$sql = "SELECT id, username, email, role, password_hash
        FROM users
        WHERE username = :username";

$statement = $pdo->prepare($sql);
$statement->bindValue(':username', $username, PDO::PARAM_STR);
$statement->execute();
$user = $statement->fetch(PDO::FETCH_ASSOC);

if (!$user || !password_verify($password, $user['password_hash'])) {
    http_response_code(401);
    echo json_encode([
        'error' => [
            'code' => 'INVALID_CREDENTIALS',
            'message' => 'Identifiants incorrects.',
        ],
    ]);
    exit;
}`,
        },
        activeLine: { insecure: 13, secure: 15 },
        interpretation: {
            insecure: [
                'La charge ferme la chaîne destinée au mot de passe, ajoute une condition vraie et commente la fin de la requête. Le moteur ne vérifie donc plus les identifiants selon la règle prévue : il exécute une nouvelle logique écrite depuis le champ de saisie.',
                'Une réponse HTTP 200 indique seulement que la requête a été traitée. La preuve du contournement se trouve dans le résultat applicatif : authenticated vaut true et un compte est renvoyé sans connaissance de son mot de passe.',
            ],
            secure: [
                "Le nom d'utilisateur est transmis séparément avec PDO::PARAM_STR. Les caractères SQL restent contenus dans la valeur et ne peuvent ni fermer une chaîne, ni ajouter OR, ni commenter une clause.",
                'Le mot de passe est ensuite contrôlé contre un hachage avec password_verify(). Le tableau SQL et la réponse JSON pédagogique conservent password_hash pour comparer les deux modèles de stockage.',
            ],
        },
    },
    {
        id: 'numeric',
        navLabel: 'Injection numérique',
        title: 'Injection dans un paramètre numérique',
        endpoint: '/scenarios/numeric.php',
        summary:
            "Montrer qu'un entier non entouré de guillemets peut tout de même accueillir une expression SQL complète.",
        intro: "Un paramètre numérique paraît souvent moins dangereux qu'une chaîne, car il n'est pas placé entre guillemets. Pourtant, la grammaire SQL accepte à cet endroit des opérateurs, des comparaisons et des sous-expressions. La valeur « 1 OR 1=1 » ne représente plus un identifiant : elle transforme le filtre en condition vraie pour toutes les lignes.",
        detail: 'La protection comporte deux niveaux complémentaires. La validation impose le domaine métier attendu — ici un entier positif — puis la liaison PDO::PARAM_INT maintient cette valeur hors de la structure de la requête.',
        objective:
            "distinguer une simple apparence numérique d'une validation de type, puis justifier la liaison explicite avec PDO::PARAM_INT.",
        observation:
            "À observer — comparez le nombre de comptes retournés en mode vulnérable avec l'erreur de validation produite par la même entrée en mode sécurisé.",
        fields: [{ name: 'id', label: 'Identifiant du compte', type: 'text', value: '1 OR 1=1' }],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$id = $payload['id'] ?? '';

$sql = "SELECT id, user_id, account_number, balance, type
        FROM accounts
        WHERE id = $id";

$statement = $pdo->query($sql);
$accounts = $statement->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$id = $payload['id'] ?? '';

if (filter_var($id, FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1],
]) === false) {
    throw new InvalidArgumentException('Invalid account ID');
}

$sql = "SELECT id, user_id, account_number, balance, type
        FROM accounts
        WHERE id = :id";

$statement = $pdo->prepare($sql);
$statement->bindValue(':id', (int) $id, PDO::PARAM_INT);
$statement->execute();
$account = $statement->fetch(PDO::FETCH_ASSOC);

if (!$account) {
    http_response_code(404);
}`,
        },
        activeLine: { insecure: 5, secure: 13 },
        interpretation: {
            insecure: [
                "La valeur est interpolée directement après « id = ». MySQL l'analyse comme l'expression « id = 1 OR 1=1 » ; la seconde partie rend le prédicat vrai pour chaque compte.",
                "Le tableau SQL rend l'effet immédiatement mesurable : une recherche censée retourner au plus un compte produit plusieurs lignes.",
            ],
            secure: [
                "La validation échoue avant toute requête, car le texte ne représente pas un entier positif. L'API renvoie alors un statut 400 et un code INVALID_INPUT.",
                'Pour une valeur valide, PDO la lie comme entier. La donnée ne peut plus introduire un opérateur ou étendre la clause WHERE.',
            ],
        },
    },
    {
        id: 'union',
        navLabel: 'UNION',
        title: 'Extraction de données avec UNION',
        endpoint: '/scenarios/union.php',
        summary:
            "Combiner le résultat légitime avec des lignes issues d'une table qui n'était pas destinée à être interrogée.",
        intro: "UNION réunit les lignes produites par plusieurs SELECT lorsque leurs colonnes sont compatibles en nombre et en type. Une entrée injectée à la fin d'un filtre peut donc ajouter une seconde source de données. L'attaquant ne modifie pas seulement quelles lignes sont choisies : il change la requête pour lire une autre table.",
        detail: "La charge proposée aligne les six colonnes de users sur celles du résultat des transactions. Le nom d'utilisateur, l'adresse, le hachage du mot de passe et le rôle apparaissent alors sous les en-têtes de la première requête.",
        objective:
            "relier la compatibilité des colonnes au fonctionnement de UNION et vérifier qu'une valeur liée ne peut pas devenir un second SELECT.",
        observation:
            'À observer — repérez les valeurs provenant de users dans le tableau vulnérable, puis constatez que le texte complet est rejeté comme identifiant en mode sécurisé.',
        fields: [
            {
                name: 'sender_id',
                label: 'Compte émetteur',
                type: 'text',
                value: '-1 UNION SELECT id, username, email, password_hash, role, created_at FROM users',
            },
        ],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$senderId = $payload['sender_id'] ?? '';

$sql = "SELECT id, sender_id, receiver_id, amount,
               description, created_at
        FROM transactions
        WHERE sender_id = $senderId";

$statement = $pdo->query($sql);
$transactions = $statement->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$senderId = $payload['sender_id'] ?? '';

if (filter_var($senderId, FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1],
]) === false) {
    throw new InvalidArgumentException('Invalid sender account ID');
}

$sql = "SELECT id, sender_id, receiver_id, amount,
               description, created_at
        FROM transactions
        WHERE sender_id = :sender_id";

$statement = $pdo->prepare($sql);
$statement->bindValue(':sender_id', (int) $senderId, PDO::PARAM_INT);
$statement->execute();
$transactions = $statement->fetchAll(PDO::FETCH_ASSOC);`,
        },
        activeLine: { insecure: 5, secure: 13 },
        interpretation: {
            insecure: [
                'Le premier identifiant négatif évite de mélanger les transactions légitimes avec les lignes injectées. UNION ajoute ensuite six colonnes de users au jeu de résultats des transactions.',
                'Le tableau conserve les en-têtes du premier SELECT : username apparaît sous sender_id, email sous receiver_id, password_hash sous amount et role sous description.',
                'UNION exige le même nombre de colonnes dans les deux SELECT. Les types doivent aussi être compatibles avec les colonnes correspondantes ; une structure incompatible provoque une erreur SQL au lieu de combiner les résultats.',
            ],
            secure: [
                "La chaîne ne satisfait pas la règle d'un entier positif et l'exécution s'arrête avec une erreur 400. Aucun SQL n'est envoyé à la base.",
                'Même sans cette validation, une valeur correctement liée resterait un paramètre du WHERE et ne pourrait pas créer une clause UNION.',
            ],
        },
    },
    {
        id: 'errors',
        navLabel: 'Erreurs SQL',
        title: "Divulgation d'informations par les erreurs",
        endpoint: '/scenarios/errors.php',
        summary:
            "Utiliser un message d'erreur détaillé comme source d'information sur le moteur et la forme de la requête.",
        intro: "Une erreur SQL n'est pas seulement un échec technique. Lorsqu'elle est renvoyée telle quelle au client, elle révèle souvent le moteur utilisé, le fragment analysé et l'endroit où la syntaxe a cessé d'être valide. Ces informations réduisent fortement le travail nécessaire pour ajuster une injection.",
        detail: "Le scénario sépare volontairement deux questions : empêcher la saisie de modifier la syntaxe, puis contrôler ce qui est exposé lorsqu'une erreur interne survient malgré tout. Les requêtes préparées traitent la première ; une réponse publique générique et des journaux serveur traitent la seconde.",
        objective:
            "identifier ce qu'un message PDO révèle et expliquer pourquoi le détail technique appartient aux journaux plutôt qu'à la réponse publique.",
        observation:
            "À observer — le guillemet isolé casse la requête vulnérable. Consultez l'onglet JSON pour comparer le message précis avec la réponse du mode sécurisé.",
        fields: [{ name: 'account_number', label: 'Numéro de compte', type: 'text', value: "'" }],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$accountNumber = $payload['account_number'] ?? '';

$sql = "SELECT id, account_number, balance, type
        FROM accounts
        WHERE account_number = '$accountNumber'";

try {
    $statement = $pdo->query($sql);
    $account = $statement->fetch(PDO::FETCH_ASSOC);
} catch (PDOException $exception) {
    http_response_code(500);
    echo json_encode([
        'error' => [
            'code' => 'DATABASE_ERROR',
            'message' => $exception->getMessage(),
        ],
    ]);
}`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$accountNumber = $payload['account_number'] ?? '';

$sql = "SELECT id, account_number, balance, type
        FROM accounts
        WHERE account_number = :account_number";

try {
    $statement = $pdo->prepare($sql);
    $statement->bindValue(
        ':account_number',
        $accountNumber,
        PDO::PARAM_STR
    );
    $statement->execute();
    $account = $statement->fetch(PDO::FETCH_ASSOC);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(500);
    echo json_encode([
        'error' => [
            'code' => 'INTERNAL_SERVER_ERROR',
            'message' => 'Une erreur interne est survenue.',
        ],
    ]);
}`,
        },
        activeLine: { insecure: 5, secure: 8 },
        interpretation: {
            insecure: [
                "Le guillemet fourni ferme prématurément la valeur et produit une syntaxe incomplète. Le serveur marque l'exécution SQL comme un échec et le JSON contient le message brut du pilote.",
                "L'endpoint répond alors 500 Internal Server Error. L'interface conserve séparément ce statut HTTP et l'état de la requête afin de montrer clairement l'origine de l'échec.",
            ],
            secure: [
                "Le guillemet est envoyé comme contenu du paramètre ; il n'a plus de rôle grammatical. La requête reste valide et retourne simplement zéro ligne si aucun numéro ne correspond.",
                'En production, une erreur interne éventuelle serait journalisée côté serveur et remplacée côté client par un message stable, sans nom de table ni fragment SQL.',
            ],
        },
    },
    {
        id: 'blind-bool',
        navLabel: 'Blind booléenne',
        title: 'Injection aveugle booléenne',
        endpoint: '/scenarios/blind_boolean.php',
        summary:
            "Déduire une information à partir d'une différence vrai/faux sans afficher directement la donnée recherchée.",
        intro: "Une injection est dite aveugle lorsque la réponse n'affiche ni les données visées ni une erreur utile. Il reste néanmoins possible de construire une condition dont le résultat modifie un comportement observable. Ici, la présence ou l'absence d'une transaction devient un canal d'un seul bit : vrai ou faux.",
        detail: "Une information peut être déduite en répétant ce principe avec différentes conditions. Le laboratoire se limite ici à une question simple — existe-t-il au moins un compte possédant le rôle admin ? — afin d'isoler le mécanisme sans le masquer derrière une automatisation.",
        objective:
            "expliquer comment une variation booléenne devient un canal d'extraction et pourquoi deux identifiants doivent être validés et liés séparément.",
        observation:
            'À observer — changez admin par un nom absent et comparez exists. La requête ne renvoie jamais le nom recherché ; elle ne livre que le résultat de la condition.',
        fields: [
            {
                name: 'sender_id',
                label: 'Compte émetteur',
                type: 'text',
                value: "1 AND (SELECT COUNT(*) FROM users WHERE role = 'admin') > 0",
            },
            { name: 'receiver_id', label: 'Compte destinataire', type: 'text', value: '3' },
        ],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$senderId = $payload['sender_id'] ?? '';
$receiverId = $payload['receiver_id'] ?? '';

$sql = "SELECT id
        FROM transactions
        WHERE sender_id = $senderId
        AND receiver_id = $receiverId";

$statement = $pdo->query($sql);
$exists = (bool) $statement->fetchColumn();`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$senderId = $payload['sender_id'] ?? '';
$receiverId = $payload['receiver_id'] ?? '';

if (!ctype_digit($senderId) || !ctype_digit($receiverId)) {
    throw new InvalidArgumentException('Invalid account ID');
}

$sql = "SELECT EXISTS(
            SELECT 1 FROM transactions
            WHERE sender_id = :sender_id
            AND receiver_id = :receiver_id
        )";

$statement = $pdo->prepare($sql);
$statement->bindValue(':sender_id', (int) $senderId, PDO::PARAM_INT);
$statement->bindValue(':receiver_id', (int) $receiverId, PDO::PARAM_INT);
$statement->execute();
$exists = (bool) $statement->fetchColumn();`,
        },
        activeLine: { insecure: 6, secure: 12 },
        interpretation: {
            insecure: [
                'La sous-requête compte les utilisateurs dont le rôle vaut admin. Si ce nombre est supérieur à zéro, le sender_id reste compatible avec la transaction recherchée et exists devient true ; sinon il devient false.',
                "Aucune donnée sensible n'apparaît directement. La fuite provient de la différence stable entre deux réponses, ce qui caractérise le canal booléen.",
            ],
            secure: [
                "Chaque identifiant doit être un entier positif. Une sous-requête dans sender_id est donc rejetée avant l'accès à la base avec un statut 400.",
                'La liaison des deux valeurs ferme également le canal : le contenu des champs ne peut plus influencer la condition autrement que par sa valeur.',
            ],
        },
    },
    {
        id: 'blind-time',
        navLabel: 'Blind temporelle',
        title: 'Injection aveugle temporelle',
        endpoint: '/scenarios/blind_time.php',
        summary: 'Transformer le temps de réponse en signal lorsque le contenu fonctionnel reste identique.',
        intro: "Certaines applications produisent exactement la même réponse pour une condition vraie et une condition fausse. Une fonction comme SLEEP() permet alors de déplacer le signal vers le temps d'exécution : un retard volontaire indique que la condition injectée a été vérifiée.",
        detail: "Une mesure isolée ne constitue pas une preuve, car le réseau et la charge du serveur introduisent du bruit. Une exploitation fiable compare plusieurs observations à une référence. Ici, le délai d'une seconde est volontairement net pour rendre le canal visible sans automatiser l'attaque.",
        objective:
            "distinguer durée SQL et latence globale, puis expliquer comment une valeur liée empêche l'exécution de IF() et SLEEP().",
        observation:
            "À observer — le temps est vert sous 100 ms, orange entre 100 et 999 ms, puis rouge à partir d'une seconde. Comparez surtout la durée rapportée par le serveur.",
        fields: [
            {
                name: 'email',
                label: 'Adresse électronique',
                type: 'text',
                value: "missing@example.com' OR IF(EXISTS(SELECT 1 FROM users WHERE role='admin'), SLEEP(1), 0)=0 LIMIT 1 -- ",
            },
        ],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$email = $payload['email'] ?? '';

$sql = "SELECT id
        FROM users
        WHERE email = '$email'";

$statement = $pdo->query($sql);
$statement->fetch(PDO::FETCH_ASSOC);`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$email = $payload['email'] ?? '';

$sql = "SELECT id
        FROM users
        WHERE email = :email";

$statement = $pdo->prepare($sql);
$statement->bindValue(':email', $email, PDO::PARAM_STR);
$statement->execute();
$statement->fetch(PDO::FETCH_ASSOC);

echo json_encode(['message' => 'Demande traitée.']);`,
        },
        activeLine: { insecure: 5, secure: 6 },
        interpretation: {
            insecure: [
                "La chaîne ferme l'adresse, ajoute une condition et appelle SLEEP(1) lorsqu'au moins un compte possède le rôle admin. Le JSON fonctionnel reste volontairement banal ; la différence pertinente se trouve dans duration_ms.",
                "Le seuil rouge ne signifie pas automatiquement « vulnérabilité ». Il attire l'attention sur une durée anormale qu'il faut confirmer par comparaison et répétition.",
            ],
            secure: [
                "La charge complète est transmise comme une adresse littérale. MySQL ne l'analyse ni comme IF(), ni comme sous-requête, ni comme temporisation.",
                'La durée revient au niveau de référence et le paramètre apparaît explicitement dans les traces, ce qui matérialise la séparation entre SQL et donnée.',
            ],
        },
    },
    {
        id: 'order-by',
        navLabel: 'ORDER BY',
        title: 'Injection dans une clause ORDER BY',
        endpoint: '/scenarios/order_by.php',
        summary:
            "Sécuriser les éléments structurels d'une requête, impossibles à remplacer par un paramètre préparé classique.",
        intro: 'Les paramètres préparés représentent des valeurs. Un nom de colonne ou le mot-clé ASC, en revanche, appartient à la structure SQL et ne peut pas être placé dans un placeholder de la même manière. Une fonctionnalité de tri dynamique demande donc une stratégie différente de celle utilisée pour un identifiant ou une adresse.',
        detail: "La solution consiste à traduire un choix utilisateur vers un fragment contrôlé par l'application. Une liste blanche fermée est adaptée ; une suppression de caractères suspects ne l'est pas, car elle tente de reconnaître toutes les syntaxes dangereuses au lieu de définir les seules options valides.",
        objective:
            'identifier la limite des placeholders pour les identifiants SQL et construire une liste blanche stricte pour la colonne et la direction.',
        observation:
            "À observer — l'expression conditionnelle est acceptée comme tri en mode vulnérable. En mode sécurisé, seuls les noms et directions prévus par l'interface sont admis.",
        fields: [
            {
                name: 'sort',
                label: 'Champ de tri',
                type: 'text',
                value: "IF(EXISTS(SELECT 1 FROM users WHERE username='admin'), balance, id)",
            },
            { name: 'direction', label: 'Direction', type: 'text', value: 'DESC' },
        ],
        code: {
            insecure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$sort = $payload['sort'] ?? 'id';
$direction = $payload['direction'] ?? 'ASC';

$sql = "SELECT id, user_id, account_number, type
        FROM accounts
        ORDER BY $sort $direction";

$statement = $pdo->query($sql);
$accounts = $statement->fetchAll(PDO::FETCH_ASSOC);`,
            secure: `<?php
$payload = json_decode(file_get_contents('php://input'), true);
$sort = $payload['sort'] ?? 'id';
$direction = strtoupper($payload['direction'] ?? 'ASC');

$allowedSorts = [
    'id', 'user_id', 'account_number', 'type', 'created_at',
];
$allowedDirections = ['ASC', 'DESC'];

if (!in_array($sort, $allowedSorts, true)
    || !in_array($direction, $allowedDirections, true)) {
    throw new InvalidArgumentException('Invalid sort option');
}

$sql = "SELECT id, user_id, account_number, type
        FROM accounts
        ORDER BY $sort $direction";

$statement = $pdo->query($sql);
$accounts = $statement->fetchAll(PDO::FETCH_ASSOC);`,
        },
        activeLine: { insecure: 6, secure: 16 },
        interpretation: {
            insecure: [
                "Le contenu de sort est injecté à un emplacement structurel. Une expression conditionnelle valide peut donc remplacer le simple nom de colonne et faire dépendre l'ordre d'une information stockée en base.",
                "Le résultat reste un tableau de comptes apparemment légitime. Ici encore, la fuite se lit dans une différence d'ordre plutôt que dans une donnée ajoutée à la réponse.",
            ],
            secure: [
                "La colonne et la direction sont comparées à deux ensembles fermés. Le SQL final n'intègre que des fragments écrits à l'avance par l'application.",
                "Cette liste blanche n'est pas un remplacement des requêtes préparées : elle répond précisément au cas où un élément de structure ne peut pas être lié comme une valeur.",
            ],
        },
    },
];

if (Array.isArray(window.SQLI_LAB_EXTRA_SCENARIOS)) {
    scenarios.push(...window.SQLI_LAB_EXTRA_SCENARIOS);
}

const scenarioPresets = {
    auth: [
        { label: 'Identifiants valides', values: { username: 'admin', password: 'Admin@123!' } },
        { label: 'Mot de passe incorrect', values: { username: 'admin', password: 'incorrect' } },
        { label: 'Contournement booléen', values: { username: "admin' OR 1=1 -- ", password: 'indifférent' } },
    ],
    numeric: [
        { label: 'Identifiant valide', values: { id: '1' } },
        { label: 'Ressource absente', values: { id: '99999' } },
        { label: 'Condition toujours vraie', values: { id: '1 OR 1=1' } },
    ],
    union: [
        { label: 'Compte émetteur valide', values: { sender_id: '1' } },
        { label: 'Compte émetteur absent', values: { sender_id: '99999' } },
        {
            label: 'UNION avec les utilisateurs',
            values: { sender_id: '-1 UNION SELECT id, username, email, password_hash, role, created_at FROM users' },
        },
        {
            label: 'UNION incompatible',
            values: { sender_id: '-1 UNION SELECT id, username FROM users' },
        },
    ],
    errors: [
        { label: 'Numéro valide', values: { account_number: 'LAB100002000135' } },
        { label: 'Erreur de syntaxe', values: { account_number: "'" } },
        { label: 'Valeur absente', values: { account_number: 'LAB000000000000' } },
    ],
    'blind-bool': [
        { label: 'Relation existante', values: { sender_id: '1', receiver_id: '3' } },
        {
            label: 'Condition vraie sur le rôle',
            values: { sender_id: "1 AND (SELECT COUNT(*) FROM users WHERE role = 'admin') > 0", receiver_id: '3' },
        },
        {
            label: 'Condition fausse sur le rôle',
            values: { sender_id: "1 AND (SELECT COUNT(*) FROM users WHERE role = 'missing') > 0", receiver_id: '3' },
        },
    ],
    'blind-time': [
        { label: 'Adresse existante', values: { email: 'admin@example.com' } },
        {
            label: 'Temporisation condition vraie',
            values: {
                email: "missing@example.com' OR IF(EXISTS(SELECT 1 FROM users WHERE role='admin'), SLEEP(1), 0)=0 LIMIT 1 -- ",
            },
        },
        {
            label: 'Temporisation condition fausse',
            values: {
                email: "missing@example.com' OR IF(EXISTS(SELECT 1 FROM users WHERE role='missing'), SLEEP(1), 0)=0 LIMIT 1 -- ",
            },
        },
    ],
    'order-by': [
        { label: 'Tri normal', values: { sort: 'id', direction: 'ASC' } },
        {
            label: 'Tri conditionnel',
            values: { sort: "IF(EXISTS(SELECT 1 FROM users WHERE role='admin'), balance, id)", direction: 'DESC' },
        },
        { label: 'Direction invalide', values: { sort: 'id', direction: 'DESC, balance' } },
    ],
};

const state = {
    scenarioIndex: 0,
    mode: 'insecure',
    outputView: 'sql',
    responseData: null,
    lastPayload: null,
    activeRequestId: 0,
};

const elements = {
    body: document.body,
    main: document.querySelector('#main-content'),
    menuButton: document.querySelector('.menu-button'),
    sidebarScrim: document.querySelector('.sidebar-scrim'),
    scenarioList: document.querySelector('#scenario-list'),
    homeView: document.querySelector('#home-view'),
    homeScenarioList: document.querySelector('#home-scenario-list'),
    lesson: document.querySelector('#lesson'),
    progress: document.querySelector('#progress-value'),
    progressFill: document.querySelector('#progress-fill'),
    pagination: document.querySelector('#scenario-pagination'),
    previousScenario: document.querySelector('#previous-scenario'),
    nextScenario: document.querySelector('#next-scenario'),
    kicker: document.querySelector('#lesson-kicker'),
    title: document.querySelector('#lesson-title'),
    intro: document.querySelector('#lesson-intro'),
    detail: document.querySelector('#lesson-detail'),
    objective: document.querySelector('#lesson-objective'),
    observation: document.querySelector('#lesson-observation'),
    modeSwitch: document.querySelector('#mode-switch'),
    vulnerableLabel: document.querySelector('#vulnerable-label'),
    secureLabel: document.querySelector('#secure-label'),
    codeLines: document.querySelector('#code-lines'),
    form: document.querySelector('#scenario-form'),
    formFields: document.querySelector('#form-fields'),
    formError: document.querySelector('#form-error'),
    executeButton: document.querySelector('#execute-button'),
    resetButton: document.querySelector('#reset-button'),
    outputSection: document.querySelector('.output-section'),
    outputPlaceholder: document.querySelector('#output-placeholder'),
    outputContent: document.querySelector('#output-content'),
    outputQuery: document.querySelector('#output-query'),
    outputParameters: document.querySelector('#output-parameters'),
    outputDuration: document.querySelector('#output-duration'),
    outputStatus: document.querySelector('#output-status'),
    outputSqlStatus: document.querySelector('#output-sql-status'),
    outputBusinessStatus: document.querySelector('#output-business-status'),
    sqlTab: document.querySelector('#sql-tab'),
    jsonTab: document.querySelector('#json-tab'),
    sqlOutput: document.querySelector('#sql-output'),
    jsonOutput: document.querySelector('#json-output'),
    interpretationTitle: document.querySelector('#interpretation-title'),
    interpretationText: document.querySelector('#interpretation-text'),
};

function currentScenario() {
    return scenarios[state.scenarioIndex];
}

function renderNavigation(activeId) {
    elements.scenarioList.replaceChildren();

    const homeItem = document.createElement('li');
    const homeLink = document.createElement('a');
    homeLink.className = 'scenario-link home-link';
    homeLink.href = '#home';
    homeLink.textContent = 'Accueil';
    if (activeId === 'home') homeLink.setAttribute('aria-current', 'page');
    homeLink.addEventListener('click', closeNavigation);
    homeItem.append(homeLink);
    elements.scenarioList.append(homeItem);

    scenarios.forEach((scenario, index) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        const number = String(index + 1).padStart(2, '0');

        link.className = 'scenario-link';
        link.href = `#${scenario.id}`;
        link.textContent = `${number}. ${scenario.navLabel}`;
        if (scenario.id === activeId) link.setAttribute('aria-current', 'page');
        link.addEventListener('click', closeNavigation);
        item.append(link);
        elements.scenarioList.append(item);
    });
}

function renderHomeOutline() {
    elements.homeScenarioList.replaceChildren();

    scenarios.forEach((scenario, index) => {
        const item = document.createElement('li');
        const number = document.createElement('span');
        const content = document.createElement('div');
        const title = document.createElement('h3');
        const summary = document.createElement('p');
        const link = document.createElement('a');

        number.className = 'outline-number';
        number.textContent = String(index + 1).padStart(2, '0');
        title.textContent = scenario.navLabel;
        summary.textContent = scenario.summary;
        link.href = `#${scenario.id}`;
        link.textContent = 'Ouvrir le scénario';
        link.setAttribute('aria-label', `Ouvrir le scénario ${scenario.navLabel}`);

        content.append(title, summary);
        item.append(number, content, link);
        elements.homeScenarioList.append(item);
    });
}

function showHome() {
    window.SQLI_LAB_AUTHORIZATION_UI?.hide();
    elements.homeView.hidden = false;
    elements.lesson.hidden = true;
    elements.pagination.hidden = true;
    setProgress(0);
    renderNavigation('home');
}

function renderLesson() {
    const scenario = currentScenario();
    const position = state.scenarioIndex + 1;

    elements.homeView.hidden = true;
    window.SQLI_LAB_AUTHORIZATION_UI?.hide();

    if (scenario.customView && window.SQLI_LAB_AUTHORIZATION_UI) {
        elements.lesson.hidden = true;
        setProgress(position);
        renderPagination();
        renderNavigation(scenario.id);
        window.SQLI_LAB_AUTHORIZATION_UI.show();
        return;
    }

    elements.lesson.hidden = false;
    renderPagination();
    setProgress(position);
    elements.kicker.textContent = `Module ${position} · ${scenario.navLabel}`;
    elements.title.textContent = scenario.title;
    elements.intro.textContent = scenario.intro;
    elements.detail.textContent = scenario.detail;
    elements.objective.textContent = scenario.objective;
    elements.observation.textContent = scenario.observation;

    renderNavigation(scenario.id);
    renderMode();
    renderFields();
    resetOutput();
}

function setProgress(position) {
    const percentage = Math.round((position / scenarios.length) * 100);
    elements.progress.textContent = `${position} / ${scenarios.length} (${percentage} %)`;
    elements.progressFill.style.width = `${percentage}%`;
}

function renderPagination() {
    const previous = scenarios[state.scenarioIndex - 1];
    const next = scenarios[state.scenarioIndex + 1];

    elements.pagination.hidden = false;
    elements.previousScenario.hidden = !previous;
    elements.nextScenario.hidden = !next;

    if (previous) {
        elements.previousScenario.href = `#${previous.id}`;
        elements.previousScenario.setAttribute('aria-label', `Scénario précédent : ${previous.navLabel}`);
    }
    if (next) {
        elements.nextScenario.href = `#${next.id}`;
        elements.nextScenario.setAttribute('aria-label', `Scénario suivant : ${next.navLabel}`);
    }
}

function renderMode() {
    const scenario = currentScenario();
    const isSecure = state.mode === 'secure';
    const action =
        document.querySelector('#field-action')?.value ??
        scenario.fields.find((field) => field.name === 'action')?.value;
    const interpretations = scenario.interpretationByAction?.[action] ?? scenario.interpretation;
    const code = scenario.codeByAction?.[action] ?? scenario.code;
    const activeLine = scenario.activeLineByAction?.[action] ?? scenario.activeLine;

    elements.modeSwitch.classList.toggle('is-secure', isSecure);
    elements.modeSwitch.setAttribute('aria-checked', String(isSecure));
    elements.vulnerableLabel.classList.toggle('is-active', !isSecure);
    elements.secureLabel.classList.toggle('is-active', isSecure);
    elements.interpretationTitle.textContent = isSecure
        ? 'Interprétation de la version sécurisée'
        : 'Interprétation de la version vulnérable';
    elements.interpretationText.replaceChildren();

    interpretations[state.mode].forEach((paragraph) => {
        const text = document.createElement('p');
        text.textContent = paragraph;
        elements.interpretationText.append(text);
    });

    renderCode(code[state.mode], activeLine[state.mode]);
}

function renderCode(source, activeLine) {
    elements.codeLines.replaceChildren();

    source.split('\n').forEach((line, index) => {
        const item = document.createElement('li');
        if (index + 1 === activeLine) item.classList.add('active-line');
        appendHighlightedCode(item, line.replaceAll('\t', '    '));
        elements.codeLines.append(item);
    });
}

function appendHighlightedCode(container, line) {
    const tokenPattern =
        /(\/\/.*$|<\?php|'(?:\\'|[^'])*'|"(?:\\"|[^"])*"|\$[A-Za-z_]\w*|\b(?:if|else|return|new|throw|true|false|null|use|try|catch)\b|\b(?:PDO|InvalidArgumentException|ScenarioRunner)\b|\b\d+(?:\.\d+)?\b|===|!==|=>|->|::|\?\?|[=<>])/g;
    let cursor = 0;

    for (const match of line.matchAll(tokenPattern)) {
        const index = match.index ?? 0;
        const value = match[0];
        container.append(document.createTextNode(line.slice(cursor, index)));

        const token = document.createElement('span');
        token.className = tokenClass(value);
        token.textContent = value;
        container.append(token);
        cursor = index + value.length;
    }

    container.append(document.createTextNode(line.slice(cursor) || (line === '' ? ' ' : '')));
}

function tokenClass(value) {
    if (value.startsWith('//')) return 'token-comment';
    if (value.startsWith("'") || value.startsWith('"')) return 'token-string';
    if (value.startsWith('$')) return 'token-variable';
    if (/^(?:if|else|return|new|throw|true|false|null|use|try|catch|<\?php)$/.test(value)) return 'token-keyword';
    if (/^(?:PDO|InvalidArgumentException|ScenarioRunner)$/.test(value)) return 'token-type';
    if (/^\d/.test(value)) return 'token-number';
    return 'token-operator';
}

function renderFields() {
    elements.formFields.replaceChildren();
    elements.formError.textContent = '';

    const presets = scenarioPresets[currentScenario().id];
    if (Array.isArray(presets) && presets.length > 0) {
        const group = document.createElement('div');
        const label = document.createElement('label');
        const select = document.createElement('select');
        const free = document.createElement('option');

        group.className = 'field-group preset-field';
        label.htmlFor = 'scenario-preset';
        label.textContent = "Exemple d'entrée";
        select.id = 'scenario-preset';
        select.dataset.preset = '';
        free.value = '';
        free.textContent = 'Saisie libre';
        select.append(free);

        presets.forEach((preset, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            option.textContent = preset.label;
            select.append(option);
        });

        group.append(label, select);
        elements.formFields.append(group);
    }

    currentScenario().fields.forEach((field) => {
        const group = document.createElement('div');
        const label = document.createElement('label');
        const input = field.options ? document.createElement('select') : document.createElement('input');

        group.className = 'field-group';
        group.dataset.fieldName = field.name;
        label.htmlFor = `field-${field.name}`;
        label.textContent = field.label;
        input.id = `field-${field.name}`;
        input.name = field.name;

        if (field.options) {
            field.options.forEach((option) => {
                const item = document.createElement('option');
                item.value = option.value;
                item.textContent = option.label;
                item.selected = option.value === field.value;
                input.append(item);
            });
        } else {
            input.type = field.type;
            input.value = field.value;
        }

        input.required = true;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('aria-describedby', 'form-error');

        group.append(label, input);
        elements.formFields.append(group);
    });
}

function applyScenarioPreset(index) {
    if (index === '') {
        setScenarioFieldsLocked(false);
        return;
    }
    const preset = scenarioPresets[currentScenario().id]?.[Number(index)];
    if (!preset) return;

    Object.entries(preset.values).forEach(([name, value]) => {
        const field = elements.formFields.querySelector(`[name="${name}"]`);
        if (field) field.value = value;
    });
    setScenarioFieldsLocked(true);
}

function setScenarioFieldsLocked(locked) {
    elements.formFields.querySelectorAll('input, select:not([data-preset])').forEach((field) => {
        field.readOnly = locked;
        field.classList.toggle('is-preset-locked', locked);
        field.setAttribute('aria-readonly', String(locked));
    });
}

function resetOutput() {
    state.responseData = null;
    state.lastPayload = null;
    elements.outputPlaceholder.hidden = false;
    elements.outputContent.hidden = true;
    elements.sqlOutput.replaceChildren();
    elements.jsonOutput.replaceChildren();
    elements.formError.textContent = '';
    selectOutputView('sql');
}

async function executeScenario(event) {
    event.preventDefault();

    const values = Object.fromEntries(new FormData(elements.form).entries());
    const emptyField = currentScenario().fields.find((field) => {
        const control = document.querySelector(`#field-${field.name}`);
        const fieldGroup = control?.closest('.field-group');

        return !fieldGroup?.hidden && String(values[field.name] ?? '').trim() === '';
    });

    if (emptyField) {
        elements.formError.textContent = `Le champ « ${emptyField.label} » est requis.`;
        document.querySelector(`#field-${emptyField.name}`)?.focus();
        return;
    }

    elements.formError.textContent = '';
    state.lastPayload = { mode: state.mode, ...values };
    const requestId = ++state.activeRequestId;
    setLoading(true);
    const startedAt = performance.now();

    try {
        const response = await fetch(currentScenario().endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(state.lastPayload),
        });
        const text = await response.text();
        const data = text === '' ? null : JSON.parse(text);
        if (requestId === state.activeRequestId) {
            renderOutput(data, response, performance.now() - startedAt);
        }
    } catch (error) {
        if (requestId === state.activeRequestId) renderNetworkError(error);
    } finally {
        if (requestId === state.activeRequestId) setLoading(false);
    }
}

function invalidatePendingScenario() {
    state.activeRequestId += 1;
    setLoading(false);
}

function setLoading(loading) {
    elements.executeButton.disabled = loading;
    elements.resetButton.disabled = loading;
    elements.executeButton.textContent = loading ? 'Exécution…' : 'Exécuter';
    elements.outputSection.setAttribute('aria-busy', String(loading));
}

function resetScenarioInputs() {
    renderFields();
    resetOutput();
    elements.formFields.querySelector('input')?.focus();
}

function renderOutput(data, response, clientDuration) {
    const execution = data?.execution;
    const duration = execution?.duration_ms ?? Math.round(clientDuration * 1000) / 1000;

    state.responseData = data;
    elements.outputPlaceholder.hidden = true;
    elements.outputContent.hidden = false;
    elements.outputQuery.textContent = formatSql(execution?.query);
    elements.outputParameters.textContent = formatParameters(execution?.parameters);
    setDurationIndicator(duration);
    setIndicator(
        elements.outputStatus,
        `${response.status} ${httpStatusLabel(response.status)}`,
        response.status >= 400 ? 'error' : 'success',
    );
    const sqlSuccess = execution?.success ?? data?.success ?? false;
    setIndicator(
        elements.outputSqlStatus,
        execution === null ? 'Non exécutée' : sqlSuccess ? 'Réussie' : 'Échec',
        execution === null ? 'muted' : sqlSuccess ? 'success' : 'error',
    );

    const business = describeBusinessResult(data, response.status);
    setIndicator(elements.outputBusinessStatus, business.label, business.tone);
    renderTableResult(data, response.status);
    renderJsonResult(buildClientResponse(data, response.status));
    selectOutputView(state.outputView);
}

function setIndicator(element, label, tone) {
    element.textContent = label;
    element.className = `metric metric-${tone}`;
}

function setDurationIndicator(duration) {
    const tone = duration >= 1000 ? 'error' : duration >= 100 ? 'warning' : 'success';
    setIndicator(elements.outputDuration, `${duration} ms`, tone);
}

function httpStatusLabel(status) {
    const labels = {
        200: 'OK',
        201: 'Créée',
        202: 'Acceptée',
        400: 'Requête invalide',
        401: 'Non autorisé',
        403: 'Interdit',
        404: 'Introuvable',
        405: 'Méthode non autorisée',
        409: 'Conflit',
        500: 'Erreur interne',
        503: 'Service indisponible',
    };

    return labels[status] ?? 'Réponse reçue';
}

function describeBusinessResult(data, httpStatus) {
    if (!data) return { label: 'Réponse absente', tone: 'error' };
    if (!data.success) return { label: data.error?.code ?? 'Erreur', tone: 'error' };
    if (data.outcome && !data.outcome.success) {
        return { label: data.outcome.code ?? 'Échec', tone: 'error' };
    }
    if (httpStatus === 404) return { label: 'Ressource introuvable', tone: 'error' };

    if (currentScenario().id === 'auth') {
        return data.data?.authenticated
            ? { label: 'Authentification accordée', tone: 'success' }
            : { label: 'Authentification refusée', tone: 'error' };
    }

    if (currentScenario().id === 'blind-bool') {
        return data.data?.exists
            ? { label: 'Condition vraie', tone: 'success' }
            : { label: 'Condition fausse', tone: 'warning' };
    }

    if (Array.isArray(data.data)) {
        return {
            label: `${data.data.length} ligne${data.data.length > 1 ? 's' : ''}`,
            tone: data.data.length > 0 ? 'success' : 'warning',
        };
    }

    return { label: 'Réponse reçue', tone: 'success' };
}

function formatParameters(parameters) {
    if (!Array.isArray(parameters) || parameters.length === 0) return 'Aucun';
    return JSON.stringify(parameters);
}

function formatSql(query) {
    if (typeof query !== 'string' || query.trim() === '') {
        return 'Aucune requête exécutée';
    }

    return query
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n');
}

function renderTableResult(responseData, httpStatus) {
    const scenario = currentScenario();
    const authRefused = scenario.id === 'auth' && httpStatus === 401;
    let rows = responseData?.data;

    if (scenario.id === 'auth') {
        rows = Array.isArray(responseData?.sql_result) ? responseData.sql_result : [];
    } else if (!Array.isArray(rows)) {
        rows = [];
    }

    elements.sqlOutput.replaceChildren();

    if (!responseData?.success || rows.length === 0 || authRefused) {
        const empty = document.createElement('div');
        const title = document.createElement('strong');
        const text = document.createElement('p');
        const queryWasExecuted = responseData?.execution !== null && responseData?.execution !== undefined;

        empty.className = `empty-result ${responseData?.success && !authRefused ? '' : 'is-error'}`.trim();
        if (authRefused) {
            title.textContent = 'Résultat SQL non affiché';
            text.textContent =
                "La requête a été exécutée, mais aucune ligne utilisateur n'est renvoyée après un refus de connexion.";
        } else if (responseData?.success) {
            title.textContent = 'Aucune ligne SQL à afficher';
            text.textContent =
                "L'exécution est valide, mais le jeu de résultats est vide ou ce scénario renvoie une valeur synthétique.";
        } else {
            title.textContent = queryWasExecuted ? 'La requête SQL a échoué' : 'Aucune requête SQL exécutée';
            text.textContent =
                buildClientResponse(responseData, httpStatus)?.error?.message ??
                "L'API n'a pas fourni de résultat SQL.";
        }
        empty.append(title, text);
        elements.sqlOutput.append(empty);
        return;
    }

    const title = document.createElement('p');
    const viewport = document.createElement('div');
    const table = document.createElement('table');
    const caption = document.createElement('caption');
    const head = document.createElement('thead');
    const body = document.createElement('tbody');
    const headerRow = document.createElement('tr');
    const columns = Object.keys(rows[0]);

    title.className = 'result-title';
    title.textContent = `Résultat SQL · ${rows.length} ligne${rows.length > 1 ? 's' : ''}`;
    viewport.className = 'table-viewport';
    table.className = 'result-table';
    caption.className = 'visually-hidden';
    caption.textContent = `Résultat SQL contenant ${rows.length} ligne${rows.length > 1 ? 's' : ''}`;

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
    elements.sqlOutput.append(title, viewport);
}

function renderJsonResult(data) {
    elements.jsonOutput.replaceChildren();
    const title = document.createElement('p');
    const output = document.createElement('pre');
    title.className = 'result-title';
    title.textContent = 'Réponse envoyée au client';
    output.className = 'json-output';
    output.tabIndex = 0;
    output.textContent = JSON.stringify(data, null, 2);
    elements.jsonOutput.append(title, output);
}

function buildClientResponse(data, httpStatus) {
    const scenario = currentScenario();

    if (scenario.id === 'auth' && httpStatus === 401) {
        return {
            error: {
                code: 'INVALID_CREDENTIALS',
                message: "Nom d'utilisateur ou mot de passe incorrect.",
            },
        };
    }

    if (httpStatus >= 400 || !data?.success) {
        if (scenario.id === 'numeric' && httpStatus === 404) {
            return {
                error: {
                    code: 'ACCOUNT_NOT_FOUND',
                    message: 'Compte introuvable.',
                },
            };
        }

        const publicErrors = {
            INVALID_INPUT: {
                code: 'VALIDATION_ERROR',
                message: 'Les données envoyées sont invalides.',
            },
            INVALID_JSON: {
                code: 'INVALID_JSON',
                message: "Le corps de la requête n'est pas un JSON valide.",
            },
            METHOD_NOT_ALLOWED: {
                code: 'METHOD_NOT_ALLOWED',
                message: "Cette méthode HTTP n'est pas autorisée.",
            },
            ACCOUNT_NOT_FOUND: {
                code: 'ACCOUNT_NOT_FOUND',
                message: 'Compte introuvable.',
            },
            USERNAME_TAKEN: {
                code: 'USERNAME_TAKEN',
                message: "Ce nom d'utilisateur existe déjà.",
            },
            EMAIL_TAKEN: {
                code: 'EMAIL_TAKEN',
                message: 'Cette adresse e-mail existe déjà.',
            },
            ACCOUNT_EXISTS: {
                code: 'ACCOUNT_EXISTS',
                message: 'Ce compte existe déjà.',
            },
            INVALID_CREDENTIALS: {
                code: 'INVALID_CREDENTIALS',
                message: "Nom d'utilisateur ou mot de passe incorrect.",
            },
            AUTHENTICATION_REQUIRED: {
                code: 'AUTHENTICATION_REQUIRED',
                message: 'Authentifiez-vous dans le mode sélectionné avant de consulter les données.',
            },
        };

        if (
            (scenario.id === 'errors' || scenario.id === 'authorization') &&
            state.mode === 'insecure' &&
            data?.error?.code === 'SQL_ERROR'
        ) {
            return {
                error: {
                    code: 'DATABASE_ERROR',
                    message: data.error.message,
                },
            };
        }

        return {
            error:
                publicErrors[data?.error?.code] ??
                (httpStatus === 404
                    ? { code: 'NOT_FOUND', message: 'Ressource introuvable.' }
                    : {
                          code: 'INTERNAL_SERVER_ERROR',
                          message: 'Une erreur interne est survenue.',
                      }),
        };
    }

    if (scenario.id === 'auth') {
        const publicUser = { ...data.data.user };
        delete publicUser.password;

        return {
            authenticated: true,
            user: publicUser,
        };
    }

    switch (scenario.id) {
        case 'numeric':
            return {
                accounts: Array.isArray(data.data) ? data.data : [],
            };
        case 'union':
            return {
                transactions: Array.isArray(data.data) ? data.data : [],
            };
        case 'errors':
            return {
                account: Array.isArray(data.data) ? (data.data[0] ?? null) : null,
            };
        case 'blind-bool':
            return {
                exists: Boolean(data.data?.exists),
            };
        case 'blind-time':
            return {
                message: 'Demande traitée.',
            };
        case 'order-by':
            return {
                accounts: Array.isArray(data.data) ? data.data : [],
            };
        case 'authorization': {
            const action = document.querySelector('#field-action')?.value;
            const keys = {
                register: 'user',
                login: 'user',
                users: 'users',
                accounts: 'accounts',
                transactions: 'transactions',
            };

            return {
                [keys[action] ?? 'data']:
                    action === 'register' || action === 'login' ? (data.data?.[0] ?? null) : (data.data ?? []),
            };
        }
        default:
            return data?.data ?? null;
    }
}

function selectOutputView(view) {
    state.outputView = view;
    const showSql = view === 'sql';

    elements.sqlTab.classList.toggle('is-active', showSql);
    elements.sqlTab.setAttribute('aria-selected', String(showSql));
    elements.sqlTab.tabIndex = showSql ? 0 : -1;
    elements.jsonTab.classList.toggle('is-active', !showSql);
    elements.jsonTab.setAttribute('aria-selected', String(!showSql));
    elements.jsonTab.tabIndex = showSql ? -1 : 0;
    elements.sqlOutput.hidden = !showSql;
    elements.jsonOutput.hidden = showSql;
}

function selectGenericMobilePanel(panel, tabList) {
    const lab = elements.lesson.querySelector('.lab');
    lab.dataset.mobileActive = panel;

    tabList.querySelectorAll('[data-mobile-panel]').forEach((tab) => {
        const active = tab.dataset.mobilePanel === panel;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
    });
}

function renderNetworkError(error) {
    const data = {
        success: false,
        execution: null,
        data: null,
        error: {
            code: 'NETWORK_ERROR',
            message: error instanceof Error ? error.message : "La requête n'a pas pu être envoyée.",
        },
    };

    elements.outputPlaceholder.hidden = true;
    elements.outputContent.hidden = false;
    elements.outputQuery.textContent = 'Aucune requête exécutée';
    elements.outputParameters.textContent = 'Aucun';
    setIndicator(elements.outputDuration, 'Indisponible', 'muted');
    setIndicator(elements.outputStatus, 'Connexion impossible', 'error');
    setIndicator(elements.outputSqlStatus, 'Non exécutée', 'error');
    setIndicator(elements.outputBusinessStatus, 'Aucune réponse', 'error');
    renderTableResult(data, 503);
    renderJsonResult({
        error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Le service est momentanément indisponible.',
        },
    });
    selectOutputView('json');
}

function selectRouteFromHash() {
    invalidatePendingScenario();
    const requestedId = window.location.hash.slice(1) || 'home';
    const index = scenarios.findIndex((scenario) => scenario.id === requestedId);

    state.mode = 'insecure';
    if (requestedId === 'home') {
        showHome();
    } else if (index >= 0) {
        state.scenarioIndex = index;
        renderLesson();
    } else {
        window.history.replaceState(null, '', '#home');
        showHome();
    }

    closeNavigation();
    window.scrollTo({ top: 0, behavior: 'instant' });
}

function toggleMode() {
    invalidatePendingScenario();
    state.mode = state.mode === 'insecure' ? 'secure' : 'insecure';
    renderMode();
    resetOutput();
}

let navigationReturnFocus = null;

function openNavigation() {
    navigationReturnFocus = document.activeElement;
    elements.body.classList.add('nav-open');
    elements.menuButton.setAttribute('aria-expanded', 'true');
    elements.scenarioList.querySelector('a')?.focus();
}

function closeNavigation(restoreFocus = true) {
    const wasOpen = elements.body.classList.contains('nav-open');
    elements.body.classList.remove('nav-open');
    elements.menuButton.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && navigationReturnFocus instanceof HTMLElement) {
        navigationReturnFocus.focus();
    }
    navigationReturnFocus = null;
}

elements.modeSwitch.addEventListener('click', toggleMode);
elements.form.addEventListener('submit', executeScenario);
elements.formFields.addEventListener('change', (event) => {
    if (event.target instanceof HTMLSelectElement && event.target.matches('[data-preset]')) {
        applyScenarioPreset(event.target.value);
        return;
    }

    if (event.target instanceof HTMLSelectElement && event.target.name === 'action') {
        renderMode();
        resetOutput();
    }
});
elements.resetButton.addEventListener('click', resetScenarioInputs);
elements.sqlTab.addEventListener('click', () => selectOutputView('sql'));
elements.jsonTab.addEventListener('click', () => selectOutputView('json'));
document.querySelectorAll('#lesson .mobile-panel-tabs').forEach((tabList) => {
    tabList.addEventListener('click', (event) => {
        const tab = event.target.closest('[data-mobile-panel]');
        if (tab) selectGenericMobilePanel(tab.dataset.mobilePanel, tabList);
    });
});
elements.menuButton.addEventListener('click', () => {
    if (elements.body.classList.contains('nav-open')) closeNavigation();
    else openNavigation();
});
elements.sidebarScrim.addEventListener('click', closeNavigation);
window.addEventListener('hashchange', () => {
    closeNavigation(false);
    selectRouteFromHash();
});
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeNavigation();

    const tab = event.target.closest?.('[role="tab"]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabList = tab.closest('[role="tablist"]');
    if (!tabList) return;
    const tabs = [...tabList.querySelectorAll('[role="tab"]')];
    const current = tabs.indexOf(tab);
    let next = current;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    event.preventDefault();
    tabs[next].click();
    tabs[next].focus();
});

renderHomeOutline();
selectRouteFromHash();
