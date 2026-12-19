# Documentation technique

## 1. Organisation de l'application

L'application présente sept scénarios d'injection SQL et un parcours d'autorisation. Chaque scénario accepte les mêmes entrées dans les modes `insecure` et `secure` afin de comparer la requête exécutée, le résultat SQL et la réponse HTTP. Le frontend utilise HTML, CSS et JavaScript natif ; les endpoints utilisent PHP, PDO et MySQL.

```text
Navigateur
  └── Nginx (127.0.0.1:8080)
       └── Apache / PHP
            ├── scénarios 1 à 7 ── MySQL db-17
            └── autorisation ───── MySQL db-8
```

`public/index.php` fournit la page. `public/assets/app.js` pilote les sept scénarios SQL et `authorization.js` le parcours d'autorisation. Les fichiers de `public/scenarios/` reçoivent les requêtes JSON. `src/Request.php` valide le format des requêtes, `ScenarioRunner.php` exécute les scénarios SQL, `AuthorizationController.php` gère le parcours avec la session PHP, et `Response.php` construit les réponses JSON. Les deux bases ont leurs propres schémas, données initiales et volumes Docker.

## 2. Contrat des scénarios SQL

Tous les endpoints ci-dessous reçoivent un `POST` JSON contenant `mode`, égal à `insecure` ou `secure`. Les autres champs sont des chaînes de caractères.

| Scénario | Endpoint | Champs d'entrée | Principe comparé |
|---|---|---|---|
| Authentification | `/scenarios/auth.php` | `username`, `password` | Concaténation des identifiants ; recherche préparée puis vérification du mot de passe. |
| Numérique | `/scenarios/numeric.php` | `id` | Expression SQL libre ; entier validé et paramètre lié. |
| UNION | `/scenarios/union.php` | `sender_id` | Modification de la requête ; entier validé et paramètre lié. |
| Erreur | `/scenarios/errors.php` | `account_number` | Erreur SQL détaillée ; recherche paramétrée. |
| Booléen aveugle | `/scenarios/blind_boolean.php` | `sender_id`, `receiver_id` | Condition déduite d'un résultat vrai ou faux ; identifiants validés. |
| Temps aveugle | `/scenarios/blind_time.php` | `email` | Condition déduite d'un délai ; valeur liée comme donnée. |
| ORDER BY | `/scenarios/order_by.php` | `sort`, `direction` | Expression de tri injectée ; colonnes et directions autorisées. |

Une réponse contient `scenario`, `mode`, `success`, `execution`, `data`, `error`, `transport` et `outcome`. `execution` présente la requête, les paramètres liés, la durée en millisecondes et le succès SQL. `transport` donne le statut HTTP. `outcome` indique le résultat fonctionnel. Ces trois niveaux peuvent différer : un mot de passe incorrect peut produire une requête SQL réussie (`execution.success: true`) et une réponse HTTP `401`. Le scénario d'authentification ajoute `sql_result` pour les connexions accordées ; il vaut `null` après un refus, même si la recherche du nom a trouvé une ligne. Une erreur de validation ne lance pas de requête et donne `execution: null`.

## 3. Parcours d'autorisation

Le parcours comporte cinq étapes dans l'interface : inscription, connexion, consultation de l'utilisateur, des comptes et des transactions. Deux endpoints complètent ce parcours pour fermer et restaurer l'état de session.

| Endpoint `POST` | Champs en plus de `mode` | Résultat principal |
|---|---|---|
| `/scenarios/authorization/register.php` | `username`, `email`, `password`, `role` | Crée l'identité et ses comptes ; HTTP `201`. |
| `/scenarios/authorization/login.php` | `username`, `password` | Ouvre une session si les identifiants sont valides. |
| `/scenarios/authorization/users.php` | `user_id`, `order_by` | Lit l'utilisateur demandé. |
| `/scenarios/authorization/accounts.php` | `user_id`, `order_by` | Lit ses comptes. |
| `/scenarios/authorization/transactions.php` | `user_id`, `order_by` | Lit ses transactions. |
| `/scenarios/authorization/logout.php` | aucun | Ferme la session. |
| `/scenarios/authorization/status.php` | aucun | Retourne l'état de la session pour l'interface. |

La connexion conserve dans la session PHP l'identifiant, le nom, le rôle et le mode. Une nouvelle tentative de connexion invalide d'abord la session précédente, y compris lorsque les identifiants sont refusés. Les consultations exigent une session correspondant au mode demandé. En mode `secure`, elles exigent aussi que `user_id` soit celui de la session ; un autre identifiant reçoit `403`, et une valeur non entière reçoit `400`. Les colonnes de tri sont choisies dans une liste propre à chaque ressource. En mode `insecure`, l'identifiant et le tri entrent dans la requête et la propriété de la ressource n'est pas vérifiée.

## 4. Modèle de données et inscription

`db-17` contient les utilisateurs, comptes et transactions nécessaires aux scénarios 1 à 7. `db-8` contient `vuln_users`, `users`, `registration_ids`, `accounts` et `transactions`. Les deux tables d'utilisateurs représentent la même inscription : la première conserve le mot de passe en clair et le rôle demandé ; la seconde conserve un hachage Argon2id et le rôle `customer`. Le code d'inscription réserve un identifiant dans `registration_ids`, insère les deux représentations avec cet identifiant, puis crée un compte courant, un compte épargne et les mouvements initiaux. L'ensemble est réalisé dans une transaction SQL. Les comptes sont communs aux deux modes et leurs numéros dérivent de l'identifiant partagé.

Les données initiales sont chargées par `database/schema-17.sql`, `database/seed-17.sql`, `database/schema-8.sql` et `database/seed-8.sql` lors de la création des volumes. Pour une base `db-8` déjà créée, `database/migrate-8-registration-ids.sql` ajoute la séquence et la positionne après les identifiants existants. La commande d'application figure dans le [README](../README.md#getting-started). Cette migration préserve les comptes existants ; elle ne crée pas rétroactivement la représentation manquante d'une ancienne inscription réalisée dans un seul mode.

## 5. Exécution et vérification

Pour une installation neuve, créer `.env` à partir de `.env.example`, renseigner les mots de passe, puis démarrer les conteneurs depuis la racine du projet.

Windows (PowerShell) :

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

Linux (Bash) :

```bash
cp .env.example .env
docker compose up --build -d
```

L'interface est disponible sur `http://127.0.0.1:8080`. `DB_*` configure la première base ; `AUTH_DB_*` sélectionne la seconde pour le parcours d'autorisation. La configuration Compose fixe les hôtes internes à `db-17` et `db-8`. Le mot de passe administrateur MySQL est fourni par `DB_ROOT_PASSWORD`.

Après installation de PHP 8.5 avec `pdo_mysql`, de Composer, de Node.js 26 avec npm et de Docker Compose, installer les dépendances et lancer les tests.

Windows (PowerShell) :

```powershell
composer install
npm ci
npm run test:backend
```

Linux (Bash) :

```bash
composer install
npm ci
npm run test:backend
```

La suite lance les tests PHPUnit, HTTP et navigateur dans une pile Compose isolée. Son accès HTTP est `127.0.0.1:8888` ; les ports MySQL d'intégration sont `3307` et `3308`. Les commandes par couche figurent dans [tests/README.md](../tests/README.md). Le [rapport d'expérimentation](rapport-experimentation.md) relie les entrées aux résultats observés.
