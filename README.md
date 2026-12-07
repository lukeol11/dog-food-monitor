# Dog Food Monitor

[![Quality checks](https://img.shields.io/github/actions/workflow/status/lukeol11/dog-food-monitor/quality-checks.yml?branch=main&label=quality%20checks&logo=githubactions&logoColor=white)](https://github.com/lukeol11/dog-food-monitor/actions/workflows/quality-checks.yml)
[![Server image](https://img.shields.io/github/actions/workflow/status/lukeol11/dog-food-monitor/server-image.yml?label=server%20image&logo=docker&logoColor=white)](https://github.com/lukeol11/dog-food-monitor/actions/workflows/server-image.yml)
[![Server version](https://img.shields.io/github/v/tag/lukeol11/dog-food-monitor?filter=server-v*&label=server&color=e0234e)](https://github.com/lukeol11/dog-food-monitor/tags)
[![License: MIT](https://img.shields.io/github/license/lukeol11/dog-food-monitor)](LICENSE)

![Node](https://img.shields.io/badge/node-26.14.0-339933?logo=nodedotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e?logo=nestjs&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169e1?logo=postgresql&logoColor=white)

| Folder                  | What it is                                                     |
| ----------------------- | -------------------------------------------------------------- |
| [`server/`](server)     | NestJS REST API: Tractive integration, health checks, Postgres |
| [`client/`](client)     | Vue 3 + Vite web app                                           |
| [`database/`](database) | Local PostgreSQL (Docker Compose) and Prisma migrations        |

## Prerequisites

- [Node.js 26.14.0](https://nodejs.org) (`.nvmrc` is included: run `nvm use`)
- [Docker](https://www.docker.com) for the local database (or a hosted PostgreSQL database)
- A [Firebase](https://console.firebase.google.com) project with **Email/Password** sign-in enabled
- A [Tractive](https://tractive.com) account

## Setup

### 1. Install

```sh
nvm use
npm install
```

### 2. Database

Start the local PostgreSQL container (skip this if you're using a hosted database):

```sh
cd database
docker compose up -d --wait
```

Defaults: user, password and database `dogfood` on port `5432`. Override them with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and `POSTGRES_PORT`.

### 3. Server environment

```sh
cp server/.env.example server/.env
```

| Variable                   | Description                                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`             | PostgreSQL connection string                                                                                                                    |
| `TRACTIVE_CLIENT_ID`       | Client ID of Tractive's web app (ask the project maintainer)                                                                                    |
| `FIREBASE_PROJECT_ID`      | Firebase project ID, used to verify sign-in tokens                                                                                              |
| `ENCRYPTION_KEY`           | Encrypts stored Tractive passwords and sessions; see below                                                                                      |
| `OPEN_WEATHER_MAP_API_KEY` | [OpenWeatherMap](https://openweathermap.org/api) API key for weather at a tracker's location. Optional: without it, weather requests return 503 |
| `AUTH_ENABLED`             | `true` (default) to require sign-in. `false` is for local development only                                                                      |
| `AUTH_DEV_EMAIL`           | With `AUTH_ENABLED=false`, every request acts as the user with this email (or a new local user with it). Defaults to `dev@localhost`            |

Generate `ENCRYPTION_KEY` once and keep it safe. Changing or losing it means every user has to reconnect their Tractive account:

```sh
openssl rand -base64 32
```

Once signed in, each user connects their own Tractive account with `PUT /users/tractive-account?email=<your email>`.

Apply database migrations:

```sh
cd server
npx prisma migrate deploy
```

### 4. Client environment

```sh
cp client/.env.example client/.env.local
```

Fill in the values from **Firebase console → Project settings → Your apps → Web app**:

| Variable                    | Description                      |
| --------------------------- | -------------------------------- |
| `VITE_FIREBASE_API_KEY`     | Web API key                      |
| `VITE_FIREBASE_AUTH_DOMAIN` | e.g. `<project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID`  | Firebase project ID              |
| `VITE_FIREBASE_APP_ID`      | Web app ID                       |

Users are created in **Firebase console → Authentication → Users**.

### 5. Run

Start the server first: the client generates its typed API client from the running server.

```sh
npm run dev -w server   # http://localhost:3000, API docs at http://localhost:3000/api
npm run dev -w client   # http://localhost:5173
```

## Running the server with Docker

Each server version publishes an image to `ghcr.io/lukeol11/dog-food-monitor-server`. [`server/docker-compose.yml`](server/docker-compose.yml) runs it; configure it with environment variables (or a `.env` file next to the compose file):

```sh
cd server
DATABASE_URL=postgresql://user:pass@host:5432/db \
TRACTIVE_CLIENT_ID=... FIREBASE_PROJECT_ID=... ENCRYPTION_KEY=... \
docker compose up -d
```

| Variable         | Default  | Description                       |
| ---------------- | -------- | --------------------------------- |
| `SERVER_VERSION` | `latest` | Image tag to run, e.g. `0.1.0`    |
| `SERVER_PORT`    | `3000`   | Host port                         |
| `AUTH_ENABLED`   | `true`   | Can't be `false` in the container |

The other variables match the [server environment](#3-server-environment) table and are required, except `OPEN_WEATHER_MAP_API_KEY`. Migrations aren't run by the container. To build the image from your working copy instead: `docker compose up -d --build`.

## Releases

Versioning is automated with [release-please](https://github.com/googleapis/release-please). Use [Conventional Commits](https://www.conventionalcommits.org) (`fix:` → patch, `feat:` → minor, `feat!:` → breaking). When changes merge to `main`, only the packages whose folders changed are versioned: their `package.json` version and `CHANGELOG.md` are updated and a `server-v<version>` or `client-v<version>` tag is created. GitHub releases are kept as drafts.

A new server version also publishes `ghcr.io/lukeol11/dog-food-monitor-server:<version>` and `:latest`. To publish an image by hand, push a tag:

```sh
git tag server-v0.1.0
git push origin server-v0.1.0
```
