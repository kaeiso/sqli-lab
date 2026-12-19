# Test suite

The suite covers the PHP classes, both MySQL schemas, all eight scenarios and
their HTTP contracts, authorization sessions and ownership rules, the browser
interface, and the Docker/Nginx/Apache/PHP configuration.

## Prerequisites

- PHP 8.5 with `pdo_mysql` and Composer
- Node.js 26 with npm
- Docker Desktop with Compose
- a local `.env` created from `.env.example`
- Chrome, Edge, or Chromium for browser tests

## Commands

From the project directory, prepare the environment and install dependencies. If `.env` already exists, skip the copy command.

Windows (PowerShell):

```powershell
Copy-Item .env.example .env
composer install
npm ci
```

Linux (Bash):

```bash
cp .env.example .env
composer install
npm ci
```

Run the complete isolated suite.

Windows (PowerShell):

```powershell
npm run test:backend
```

Linux (Bash):

```bash
npm run test:backend
```

The command first runs unit tests, then starts the dedicated Compose project
`sqli-lab-tests` with one application and two independent databases. It runs
integration, HTTP, authorization, and frontend tests and removes that project's
containers and volumes afterward. Its HTTP gateway uses `127.0.0.1:8888`, so
the main application can remain available on `127.0.0.1:8080`. Add `-- --keep`
to keep the stack running.

Windows (PowerShell):

```powershell
npm run test:backend -- --keep
```

Linux (Bash):

```bash
npm run test:backend -- --keep
```

Run an individual layer.

Windows (PowerShell):

```powershell
composer test
composer test:integration
npm run test:api
npm run test:frontend
composer test:coverage
```

Linux (Bash):

```bash
composer test
composer test:integration
npm run test:api
npm run test:frontend
composer test:coverage
```

All individual commands except `composer test` require the test stack to be
running on `127.0.0.1:8888`. Integration tests also use the database ports published by
`compose.test.yaml` on `127.0.0.1:3307` and `127.0.0.1:3308`. Browser tests
look for Chrome, Edge, or Chromium. If the browser is installed elsewhere, set its absolute path before running the browser tests (replace the example path):

Windows (PowerShell):

```powershell
$env:SQLI_LAB_BROWSER_PATH = 'C:\path\to\chrome.exe'
```

Linux (Bash):

```bash
export SQLI_LAB_BROWSER_PATH=/path/to/chromium
```

Code coverage additionally requires PCOV or Xdebug
with coverage enabled. After using `--keep`, stop and remove the isolated stack
with the following command.

Windows (PowerShell):

```powershell
docker compose --project-name sqli-lab-tests --file compose.yaml --file compose.test.yaml down --volumes --remove-orphans
```

Linux (Bash):

```bash
docker compose --project-name sqli-lab-tests --file compose.yaml --file compose.test.yaml down --volumes --remove-orphans
```
