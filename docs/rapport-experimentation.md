# Rapport d'expérimentation

## 1. Objet et méthode

L'expérimentation compare, pour une même entrée, la construction SQL et le résultat des modes `insecure` et `secure`. Les sept premiers scénarios utilisent les données initiales de `db-17` et les entrées de [tests/fixtures/payloads.json](../tests/fixtures/payloads.json). Le parcours d'autorisation utilise `db-8` et les entrées des [tests d'autorisation](../tests/Authorization/authorization.test.mjs). Les effectifs de lignes indiqués pour les scénarios SQL concernent la base initiale ; une base enrichie peut donner d'autres effectifs.

Pour reproduire le protocole, préparer l'environnement et lancer la suite depuis la racine du projet. Les prérequis figurent dans le [README](../README.md#testing). Si `.env` existe déjà, conserver ce fichier et commencer par l'installation des dépendances.

Windows (PowerShell) :

```powershell
Copy-Item .env.example .env
composer install
npm ci
npm run test:backend
```

Linux (Bash) :

```bash
cp .env.example .env
composer install
npm ci
npm run test:backend
```

La suite initialise une pile Docker distincte, exécute les tests PHP et HTTP, puis vérifie l'interface dans le navigateur. La vérification finale s'est terminée sans échec : 33 tests unitaires PHP, 19 tests d'intégration, 118 tests API/sécurité/infrastructure, 70 tests d'autorisation et 15 tests frontend, soit 255 tests.

## 2. Scénarios d'injection SQL

### Authentification

Entrée de référence : `username=admin`, `password=Admin@123!`. Les deux modes authentifient l'utilisateur. Entrée étudiée : `username=admin`, `password=' OR 1=1 -- `.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `200`, `authenticated=true` | La condition ajoutée au mot de passe rend la sélection vraie. |
| `secure` | HTTP `401`, `authenticated=false` | La recherche par nom est paramétrée ; `password_verify` refuse le mot de passe fourni. |

Une valeur incorrecte sans injection donne également `401` dans les deux modes. Après un refus, `sql_result` vaut `null` et aucune ligne utilisateur n'est renvoyée. En mode `secure`, la recherche du nom peut néanmoins réussir avant que la vérification du mot de passe échoue ; `execution.success` et le statut HTTP décrivent ces deux étapes séparément.

### Paramètre numérique

Entrée de référence : `id=1`, un compte retourné dans les deux modes. Entrée étudiée : `id=1 OR 1=1`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `200`, 12 comptes | La condition rend le filtre vrai pour toutes les lignes initiales. |
| `secure` | HTTP `400`, `INVALID_INPUT` | L'entrée ne correspond pas à un identifiant entier valide. |

### UNION

Entrée de référence : `sender_id=1`, transactions de cet expéditeur dans les deux modes. Entrée étudiée : `sender_id=-1 UNION SELECT id, username, email, password_hash, role, created_at FROM users`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `200`, 7 lignes, dont une liée à `admin` | La sélection ajoutée réutilise les six colonnes attendues et mêle des données d'utilisateurs au résultat des transactions. |
| `secure` | HTTP `400`, `INVALID_INPUT` | L'identifiant n'est pas accepté comme entier. |

Un `UNION` limité à deux colonnes produit `SQL_ERROR` et HTTP `500` dans le mode vulnérable : le nombre de colonnes doit correspondre à celui de la sélection initiale.

### Erreur SQL

Entrée de référence : `account_number=LAB100002000135`, un compte dans les deux modes. Entrée étudiée : une apostrophe seule, `account_number='`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `500`, `SQL_ERROR` et détail de l'erreur MySQL | L'apostrophe rompt la syntaxe de la requête concaténée. |
| `secure` | HTTP `200`, liste vide | La même apostrophe est recherchée comme valeur de compte. |

### Condition booléenne aveugle

Le `receiver_id` vaut `3`. Deux valeurs de `sender_id` sont comparées : `1 AND (SELECT COUNT(*) FROM users WHERE role = 'admin') > 0` et la même expression avec `role = 'unknown_role'`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | `data.exists=true` pour `admin`, `false` pour `unknown_role` | La différence de réponse révèle la valeur de la condition. |
| `secure` | HTTP `400`, `INVALID_INPUT` pour les deux expressions | Le champ n'admet qu'un identifiant entier. |

Avec les valeurs ordinaires `sender_id=1` et `receiver_id=3`, les deux modes retournent `data.exists=true`.

### Condition temporelle aveugle

Entrée étudiée : `email=missing@example.com' OR IF(EXISTS(SELECT 1 FROM users WHERE role='admin'), SLEEP(1), 0)=0 LIMIT 1 -- `. La condition témoin remplace `admin` par `unknown_role`. La réponse de ce scénario indique seulement que la requête a été reçue ; l'observation porte donc sur le temps HTTP.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | Sur trois mesures par condition, médiane de la condition vraie ≥ 800 ms et écart avec la condition fausse ≥ 700 ms | Le délai est déclenché par la condition SQL vraie. |
| `secure` | Écart de médiane inférieur à 700 ms entre les deux entrées | Le contenu de `email` est lié comme valeur ; il ne commande pas `SLEEP`. |

Ces seuils sont les assertions du test ; les durées exactes dépendent de la machine.

### Expression de tri

Entrée de référence : `sort=id`, `direction=ASC`, 12 comptes dans l'ordre des identifiants. Entrée étudiée : `sort=IF(EXISTS(SELECT 1 FROM users WHERE username='admin'), balance, id)`, `direction=DESC`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `200`, 12 comptes ; la trace SQL contient `IF(...)` | L'expression fournie devient une partie du tri SQL. |
| `secure` | HTTP `400`, `INVALID_INPUT` | La colonne de tri doit appartenir à la liste autorisée. |

## 3. Parcours d'autorisation

Le parcours comporte cinq étapes. Le premier parcours suit le compte nouvellement inscrit jusqu'aux consultations. Ahmed (`id=2`) fournit ensuite une référence fixe pour comparer les deux modes et modifier les entrées. Les tests créent un nom d'utilisateur et une adresse uniques à chaque exécution ; l'identifiant du nouveau compte n'est donc pas constant.

### Inscription

Entrée étudiée : un nouvel utilisateur avec `password=Lab@123!` et `role=admin`, inscrit une fois avec chaque valeur de `mode`.

| Mode demandé | Résultat | Interprétation |
|---|---|---|
| `insecure` | HTTP `201`, `ACCOUNT_CREATED` ; la réponse présente le mot de passe en clair et le rôle `admin`. | Le mode demandé détermine la représentation affichée. |
| `secure` | HTTP `201`, `ACCOUNT_CREATED` ; la réponse présente un hachage Argon2id et le rôle `customer`. | Le rôle demandé n'est pas attribué à la représentation protégée. |

Chaque inscription insère simultanément les deux représentations avec le même identifiant, puis crée deux comptes communs aux deux modes : un compte courant à `0` et un compte épargne à `10 000`. Deux mouvements de `10 000` réalisent la dotation initiale. Quatre inscriptions alternées entre les modes produisent quatre identifiants distincts et huit numéros de compte distincts. Un nom ou un courriel déjà présent reçoit respectivement `409 USERNAME_TAKEN` ou `409 EMAIL_TAKEN`.

### Connexion

Première entrée de référence : le nom d'utilisateur créé à l'étape précédente avec `password=Lab@123!`. Seconde entrée de référence : `username=ahmed`, `password=Ahmed@123!`. Entrée refusée : `username=ahmed`, `password=incorrect`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | Le nouveau compte et Ahmed : HTTP `200`, `AUTHENTICATED`. Mot de passe incorrect : HTTP `401`, `INVALID_CREDENTIALS`. | La requête compare directement le nom et le mot de passe stocké en clair. |
| `secure` | Le nouveau compte et Ahmed : HTTP `200`, `AUTHENTICATED`. Mot de passe incorrect : HTTP `401`, `INVALID_CREDENTIALS`. | La recherche du nom est paramétrée ; le mot de passe est vérifié contre le hachage. |

Dans les deux modes, une tentative refusée après une connexion réussie ferme la session précédente. Une consultation qui suit reçoit `401 AUTHENTICATION_REQUIRED`. La requête SQL de la tentative refusée peut néanmoins avoir réussi : `execution.success=true` décrit SQL, tandis que `outcome.success=false` décrit la connexion.

### Consultation de l'utilisateur

Première entrée de référence : après connexion du nouveau compte, son identifiant retourné à l'inscription avec `order_by=id ASC`. Pour la seconde référence, ouvrir une session `ahmed` dans le même mode et utiliser `user_id=2`, `order_by=id ASC`. L'entrée modifiée est `user_id=2 OR 1=1`, avec le même tri.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | Nouveau compte et Ahmed : HTTP `200`, ligne de l'utilisateur consulté. Entrée modifiée : HTTP `200`, davantage de lignes. | L'expression fournie étend le filtre SQL. |
| `secure` | Nouveau compte et Ahmed : HTTP `200`, ligne de l'utilisateur connecté. Entrée modifiée : HTTP `400`, `INVALID_INPUT`. | L'identifiant doit être un entier correspondant à la session. |

La demande de `user_id=3` depuis la session du compte `ahmed` reçoit `403 FORBIDDEN` en mode `secure`.

### Consultation des comptes

Première entrée de référence : le nouvel identifiant après connexion du compte créé, avec `order_by=id ASC`. Pour la seconde référence, ouvrir une session `ahmed` dans le même mode et utiliser `user_id=2`, `order_by=id ASC`. L'entrée modifiée est `user_id=2 OR 1=1`, `order_by=id DESC`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | Nouveau compte : courant à `0` et épargne à `10 000`. Ahmed : courant à `125 000` et épargne à `450 000`. Entrée modifiée : HTTP `200`, davantage de comptes que pour `user_id=2`. | Le filtre peut inclure les comptes d'autres utilisateurs. |
| `secure` | Les mêmes comptes pour chaque session. Entrée modifiée : HTTP `400`, `INVALID_INPUT`. | La consultation est limitée à l'identifiant de session. |

Les deux modes retrouvent aussi les mêmes identifiants de comptes pour une nouvelle inscription. Un autre identifiant valide reçoit `403 FORBIDDEN` en mode `secure`.

### Consultation des transactions

Première entrée de référence : le nouvel identifiant après connexion du compte créé, avec `order_by=id ASC`. Pour la seconde référence, ouvrir une session `ahmed` dans le même mode et utiliser `user_id=2`, `order_by=id ASC`. L'entrée modifiée est `user_id=2 OR 1=1`, `order_by=id DESC`.

| Mode | Résultat | Interprétation |
|---|---|---|
| `insecure` | Nouveau compte : deux mouvements de `10 000`. Ahmed : deux mouvements liés à son compte courant, de `5 000` et `7 500`. Entrée modifiée : HTTP `200`, davantage de transactions que pour `user_id=2`. | Le filtre peut intégrer les mouvements d'autres comptes. |
| `secure` | Les mêmes mouvements pour chaque session. Entrée modifiée : HTTP `400`, `INVALID_INPUT`. | L'identifiant est validé et comparé à la session. |

Une demande portant sur un autre identifiant valide reçoit `403 FORBIDDEN` en mode `secure`. Pour les trois consultations, le tri protégé accepte uniquement les colonnes prévues pour la ressource ; une expression de tri invalide reçoit `400 INVALID_INPUT`. En mode `insecure`, un tri SQL invalide produit `500 SQL_ERROR` et la trace conserve la requête exécutée.

### État de session

Sans session ou avec une session ouverte dans l'autre mode, les trois consultations reçoivent `401 AUTHENTICATION_REQUIRED`. `status.php` retourne `SESSION_ACTIVE` après connexion, y compris après rechargement de la page, puis `SESSION_INACTIVE` après déconnexion. `logout.php` retourne `SIGNED_OUT` ; une consultation ultérieure reçoit `401`. Une requête `GET` vers `login.php` retourne `405` sans fermer une session valide.

## 4. Lecture des traces

L'interface montre la requête, les paramètres, la durée, le résultat SQL et la réponse JSON. `execution.success` décrit l'exécution de la requête ; `transport.status` est le statut HTTP ; `outcome` décrit le résultat fonctionnel. Cette distinction permet notamment de lire un `401` d'authentification malgré une recherche SQL réussie. Les [tests API](../tests/Api), les [tests d'autorisation](../tests/Authorization) et le [test navigateur](../tests/Frontend/browser.test.mjs) permettent de reproduire les relevés.
