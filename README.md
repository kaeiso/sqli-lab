[![CI](https://github.com/kaeiso/sqli-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/kaeiso/sqli-lab/actions/workflows/ci.yml)
![PHP](https://img.shields.io/badge/PHP-8.5-555555?logo=php&logoColor=white&labelColor=777BB4)
![MySQL](https://img.shields.io/badge/MySQL-9.7-555555?logo=mysql&logoColor=white&labelColor=4479A1)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

# SQLi-Lab

**An Interactive SQL Injection Learning Environment**

SQLi-Lab is an educational web application for studying SQL injection and authorization failures in a controlled environment. Eight interactive scenarios compare vulnerable implementations with secure alternatives using fictional banking data. The interface shows the SQL query, bound parameters, execution time, database result, and client response.

## Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Scenarios](#scenarios)
- [Testing](#testing)
- [Documentation](#documentation)

## Features

SQLi-Lab covers seven injection techniques and one authorization scenario:

| Scenario | Description |
|---|---|
| **Authentication Bypass** | Bypassing an authentication check by changing SQL conditions. |
| **Numeric Injection** | Altering query logic through a numeric parameter. |
| **UNION-Based Injection** | Combining query results to retrieve unintended information. |
| **Error-Based Injection** | Revealing database details through an error response. |
| **Boolean-Based Blind Injection** | Inferring a condition from differences in responses. |
| **Time-Based Blind Injection** | Inferring a condition from an execution delay. |
| **ORDER BY Injection** | Changing a sorting expression through user input. |
| **Authorization** | Registering, logging in, and comparing access to users, accounts, and transactions. |

Each scenario includes:

- **Two execution modes** — compare vulnerable and secure behavior with the same inputs.
- **Interactive examples** — use a preset or enter a custom value.
- **SQL and result views** — inspect the query, parameters, SQL result, HTTP status, JSON response, and duration.
- **Explanations** — relate the observed behavior to the relevant implementation and correction.

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| HTTP gateway | Nginx |
| Web server | Apache HTTP Server |
| Backend | PHP 8.5 |
| Database | MySQL 9.7 |
| Database access | PDO |
| Containerization | Docker, Docker Compose |
| Dependency management | Composer 2; Node.js 26 and npm for test and quality tooling |
| Testing | PHPUnit, Node.js test runner, browser tests |
| Code checks | PHPStan, PHP_CodeSniffer (PHPCS), ESLint, Stylelint, Prettier, html-validate |
| Continuous integration checks and GHCR image publication. | GitHub Actions |

The application uses native PHP and JavaScript without application frameworks.

## Getting Started

### Prerequisites

- Docker Desktop or Docker Engine with the Compose plugin
- Available localhost port `8080`

### Installation

Copy `.env.example` to `.env`, then replace the example database passwords with your own values.

Windows (PowerShell):

```powershell
Copy-Item .env.example .env
```

Linux (Bash):

```bash
cp .env.example .env
```

Docker Compose reads `.env` from the project directory. No local PHP, Composer, or Node.js installation is required to run the application.

### Running the Laboratory

From the project directory, start the application.

Windows (PowerShell):

```powershell
docker compose up -d
```

Linux (Bash):

```bash
docker compose up -d
```

Open <http://127.0.0.1:8080>. Use the command corresponding to the intended action:

| Action | Windows (PowerShell) | Linux (Bash) |
|---|---|---|
| Stop the application | `docker compose down` | `docker compose down` |
| Remove both database volumes and recreate the initial data on the next start | `docker compose down --volumes` | `docker compose down --volumes` |
| Pull the latest published application image | docker compose pull | docker compose pull |
| Rebuild the application image locally from source | docker compose up --build -d | docker compose up --build -d |

If you already created accounts with an earlier version, update the scenario 8 database once before registering another user. This preserves your existing data.

Windows (PowerShell):

```powershell
Get-Content -Raw database/migrate-8-registration-ids.sql | docker compose exec -T db-8 sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot "$MYSQL_DATABASE"'
```

Linux (Bash):

```bash
docker compose exec -T db-8 sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot "$MYSQL_DATABASE"' < database/migrate-8-registration-ids.sql
```

The migration reserves identifiers above those already present in either user table. Existing one-mode registrations remain in their original table; new registrations create both representations together.

## Project Structure

```text
sqli-lab/
|-- .github/workflows/ci.yml
|-- config/                 # Nginx, Apache and PHP settings
|-- database/               # schemas, seeds and registration-ID migration
|-- docs/                   # specification, technical documentation and experiment report
|-- public/
|   |-- index.php
|   |-- assets/              # app.js, authorization.js, style.css
|   `-- scenarios/           # seven SQLi endpoints and authorization/ (seven endpoints)
|-- src/                    # application, scenario, response and authorization classes
|-- tests/                  # unit, integration, API, authorization, browser and infrastructure tests
|-- .env.example
|-- .dockerignore
|-- .gitignore
|-- compose.yaml
|-- compose.test.yaml
|-- composer.json
|-- Dockerfile
|-- package.json
`-- README.md
```

| Directory / File | Purpose |
|---|---|
| `.github/workflows/ci.yml` | Continuous integration checks. |
| `config/` | Nginx gateway, Apache and PHP runtime configuration. |
| `database/` | Separate schema and seed files for the two databases, plus the registration-ID migration. |
| `docs/` | Project specification, technical documentation, and experiment report. |
| `public/` | Web interface, static assets, and scenario endpoints. |
| `src/` | Namespaced PHP classes for database access, requests, responses, and scenarios. |
| `tests/` | Automated tests and the isolated test-stack runner. |
| `Dockerfile` | PHP application container configuration. |
| `compose.yaml` | Local HTTP gateway, application, and both database services. |
| `compose.test.yaml` | Test gateway on port `8888` and local-only database ports for integration tests. |
| `composer.json` and `package.json` | PHP and JavaScript development dependencies. |
| `.env.example` | Template for environment-specific settings. |

## Configuration

Application and database settings are managed through environment variables. Copy `.env.example` to `.env`; the local file is excluded from Git and the Docker build context.

| Variable | Purpose |
|---|---|
| `DB_HOST` | Host for scenarios 1–7 when running PHP directly; Compose uses `db-17`. |
| `DB_PORT` | MySQL port inside the Compose network (default `3306`). |
| `DB_NAME` | Database name used independently on both MySQL services. |
| `DB_USER` | Application database user. |
| `DB_PASSWORD` | Password of the application database user. |
| `AUTH_DB_HOST` | Host for scenario 8 when running PHP directly; Compose uses `db-8`. |
| `AUTH_DB_PORT` | MySQL port for scenario 8 when running PHP directly. |
| `DB_ROOT_PASSWORD` | MySQL root password used to initialize the containers. |

The HTTP gateway listens on `127.0.0.1:8080` and forwards requests to the PHP application. The application and both databases remain on an internal Docker network; the databases store their data in separate volumes. Database ports are published only when using the test override.

## Scenarios

Scenarios 1–7 use the first database and demonstrate injection in authentication, numeric input, `UNION`, errors, boolean and time-based observations, and `ORDER BY`. Scenario 8 has its own database and a five-step course: registration, login, then access to users, accounts, and transactions. A logout endpoint closes the session, and a status endpoint lets the interface restore the active server session after a reload or tab change.

| Mode | Behavior |
|---|---|
| **Vulnerable** | Demonstrates how unsafe SQL construction or missing ownership checks can disclose unintended data. |
| **Secure** | Uses prepared statements, input validation, password verification, ownership checks, and allowlists where appropriate. |

Each new registration creates the same identity and identifier in both authorization modes within one database transaction. The vulnerable representation stores the password and requested role; the secure representation stores an Argon2id hash and assigns the customer role. Both modes use the same two bank accounts for that identity. The authorization course keeps one execution mode across its steps. Responses distinguish the executed SQL, the HTTP status, and the result delivered to the client.

## Testing

Install PHP 8.5 with `pdo_mysql`, Composer, Node.js 26 with npm, and Docker with Compose. Then run the complete test suite.

Windows (PowerShell):

```powershell
composer install
npm ci
npm run test:backend
```

Linux (Bash):

```bash
composer install
npm ci
npm run test:backend
```

The command runs PHPUnit unit and integration tests, HTTP scenario tests, authorization tests, and frontend browser and source tests. It creates an isolated Compose project on `127.0.0.1:8888` and removes its containers and volumes when finished; the main application remains on `127.0.0.1:8080`. Docker must be running. See [`tests/README.md`](tests/README.md) for individual commands and coverage requirements.

The automated checks exercise normal behavior, invalid requests, vulnerable and secure modes, response codes, session and ownership rules, SQL traces, and the desktop and mobile interface. CI also runs the configured PHP, JavaScript, CSS, HTML, and formatting checks.

## Documentation

The deliverables are the [project specification](docs/project_spec.pdf), [technical documentation](docs/documentation-technique.md), and [experiment report](docs/rapport-experimentation.md). Test-suite commands and prerequisites are documented in [`tests/README.md`](tests/README.md).
