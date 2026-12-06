[![CI](https://github.com/harkaso/sqli-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/harkaso/sqli-lab/actions/workflows/ci.yml)
![PHP](https://img.shields.io/badge/PHP-8.5-555555?logo=php&logoColor=white&labelColor=777BB4)
![MySQL](https://img.shields.io/badge/MySQL-9.7-555555?logo=mysql&logoColor=white&labelColor=4479A1)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cGF0aCBmaWxsPSIjZmZmIiBkPSJNOC43NiAxbDEwLjA1NSAxMTIuODgzIDQ1LjExOCAxMi41OCA0NS4yNDQtMTIuNjI2TDExOS4yNCAxSDguNzZ6bTg5LjU5MSAyNS44NjJsLTMuMzQ3IDM3LjYwNS4wMS4yMDMtLjAxNC40Njd2LS4wMDRsLTIuMzc4IDI2LjI5NC0uMjYyIDIuMzM2TDY0IDEwMS42MDd2LjAwMWwtLjAyMi4wMTktMjguMzExLTcuODg4TDMzLjc1IDcyaDEzLjg4M2wuOTg1IDExLjA1NCAxNS4zODYgNC4xNy0uMDA0LjAwOHYtLjAwMmwxNS40NDMtNC4yMjlMODEuMDc1IDY1SDQ4Ljc5MmwtLjI3Ny0zLjA0My0uNjMxLTcuMTI5TDQ3LjU1MyA1MWgzNC43NDlsMS4yNjQtMTRIMzAuNjRsLS4yNzctMy4wNDEtLjYzLTcuMTMxTDI5LjQwMSAyM2g2OS4yODFsLS4zMzEgMy44NjJ6Ii8+PC9zdmc+)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

# SQLi-Lab

**An Interactive SQL Injection Learning Environment**

SQLi-Lab is an educational web application designed to explore SQL injection (SQLi) vulnerabilities in a controlled environment. Through interactive scenarios, it demonstrates how SQL injection attacks work, their potential impact, and how to prevent them using secure coding practices.

The laboratory allows users to experiment with vulnerable implementations and compare their behavior with secure alternatives, using fictional data and a locally isolated environment.


## Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Scenarios](#scenarios)
- [Testing](#testing)
- [Security Notice](#security-notice)
- [Documentation](#documentation)

## Features

SQLi-Lab covers seven SQL injection techniques:

| Scenario | Description |
|---|---|
| **Authentication Bypass** | Bypassing authentication checks by manipulating SQL conditions. |
| **Numeric Injection** | Altering query logic through vulnerable numeric parameters. |
| **UNION-Based Injection** | Combining query results to retrieve unintended information. |
| **Error-Based Injection** | Exploiting database error messages to reveal internal information. |
| **Boolean-Based Blind Injection** | Inferring information from differences in application responses. |
| **Time-Based Blind Injection** | Inferring information through conditional SQL execution delays. |
| **ORDER BY Injection** | Manipulating SQL sorting expressions through user-controlled input. |

Each scenario is designed to include:

- **Dual execution modes** — Switch between vulnerable and secure implementations.
- **Interactive testing** — Submit custom inputs and observe their effects.
- **SQL query visualization** — Examine how user input affects query construction.
- **Execution results** — Inspect database responses, errors, and execution behavior.
- **Security explanations** — Understand the vulnerability and the techniques used to prevent it.

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | PHP 8.5 |
| Database | MySQL 9.7 |
| Database Access | PDO (MySQL Driver) |
| Containerization | Docker, Docker Compose |
| Testing | Browser DevTools, Burp Suite Community (optional), curl (optional) |

The application uses native PHP and JavaScript without additional application frameworks.

## Getting Started

### Prerequisites

- Docker
- Docker Compose

### Installation

*Setup instructions will be added after the Docker environment is configured.*

### Running the Laboratory

*Startup, access, and database reset instructions will be added after implementation.*

## Project Structure

```text
sqli-lab/
├── database/
│   └── init.sql
├── docs/
│   └── project_spec.pdf
├── public/
│   ├── index.php
│   ├── assets/
│   │   ├── app.js
│   │   └── style.css
│   └── scenarios/
│       ├── auth.php
│       ├── numeric.php
│       ├── union.php
│       ├── errors.php
│       ├── blind_boolean.php
│       ├── blind_time.php
│       └── order_by.php
├── src/
│   ├── Database.php
│   └── ScenarioRunner.php
├── .env.example
├── .gitignore
├── docker-compose.yml
├── Dockerfile
└── README.md
```

| Directory / File | Purpose |
|---|---|
| `database/` | Database initialization and fictional test data. |
| `docs/` | Project specifications and technical documentation. |
| `public/` | Web interface, static assets, and scenario endpoints. |
| `src/` | Shared database access and scenario execution logic. |
| `Dockerfile` | PHP application container configuration. |
| `docker-compose.yml` | Service orchestration and container configuration. |
| `.env.example` | Template for environment-specific settings. |

## Configuration

Application and database settings are managed through environment variables.

The `.env.example` file serves as a configuration template. Local environment files containing credentials or machine-specific settings must not be committed to version control.

*The required configuration parameters will be documented after the Docker setup is finalized.*

## Scenarios

Each scenario illustrates a different SQL injection mechanism and provides a comparison between vulnerable and secure implementations.

| Mode | Behavior |
|---|---|
| **Vulnerable** | Demonstrates how unsafe query construction can allow user-controlled input to alter SQL execution. |
| **Secure** | Demonstrates appropriate protections that prevent input from being interpreted as unintended SQL syntax. |

Depending on the scenario, mitigations include parameterized queries, input validation, password hashing and verification, safe error handling, and allowlists for SQL structural elements.

The comparison focuses on both the observable impact of the vulnerability and the technical reasoning behind its correction.

## Testing

The laboratory is intended to support reproducible experiments across all seven scenarios.

Tests will compare normal application behavior with SQL injection attempts in both vulnerable and secure modes.

The validation process will cover:

- Normal inputs and expected database results.
- Manipulated numeric and authentication parameters.
- `UNION`-based data retrieval.
- Information disclosure through database errors.
- Boolean-based and time-based inference.
- Unauthorized modification of SQL sorting expressions.
- Verification that security mitigations prevent the corresponding injections.

*Detailed test cases and results will be documented after implementation.*

## Security Notice

> [!WARNING]
> **SQLi-Lab contains intentionally vulnerable code and must only be used in controlled educational environments.**

- Run the laboratory exclusively on localhost or within an isolated educational network.
- Never expose vulnerable endpoints to the public Internet.
- Use fictional accounts and test data only.
- Restrict database permissions to the minimum required.
- Keep the environment isolated from production systems.
- Never deploy this application in production.

## Documentation

The project requirements and specifications are available in [`docs/project_spec.pdf`](docs/project_spec.pdf).

Additional technical documentation and experimental results will be included as the project progresses.
