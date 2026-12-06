# Dog Food Monitor

[![Quality checks](https://img.shields.io/github/actions/workflow/status/lukeol11/dog-food-monitor/quality-checks.yml?branch=main&label=quality%20checks&logo=githubactions&logoColor=white)](https://github.com/lukeol11/dog-food-monitor/actions/workflows/quality-checks.yml)
[![Release](https://img.shields.io/github/actions/workflow/status/lukeol11/dog-food-monitor/release.yml?branch=main&label=release&logo=githubactions&logoColor=white)](https://github.com/lukeol11/dog-food-monitor/actions/workflows/release.yml)
[![Server version](https://img.shields.io/github/v/release/lukeol11/dog-food-monitor?filter=server-v*&label=server&color=e0234e)](https://github.com/lukeol11/dog-food-monitor/releases?q=server-v)
[![Client version](https://img.shields.io/github/v/release/lukeol11/dog-food-monitor?filter=client-v*&label=client&color=42b883)](https://github.com/lukeol11/dog-food-monitor/releases?q=client-v)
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

| Variable              | Description                                                                |
| --------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`        | PostgreSQL connection string                                               |
| `TRACTIVE_EMAIL`      | Tractive account email                                                     |
| `TRACTIVE_PASSWORD`   | Tractive account password                                                  |
| `TRACTIVE_CLIENT_ID`  | Client ID of Tractive's web app (ask the project maintainer)               |
| `FIREBASE_PROJECT_ID` | Firebase project ID, used to verify sign-in tokens                         |
| `AUTH_ENABLED`        | `true` (default) to require sign-in. `false` is for local development only |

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

Each server release publishes an image to `ghcr.io/lukeol11/dog-food-monitor-server`. [`server/docker-compose.yml`](server/docker-compose.yml) runs it; configure it with environment variables (or a `.env` file next to the compose file):

```sh
cd server
DATABASE_URL=postgresql://user:pass@host:5432/db \
TRACTIVE_EMAIL=... TRACTIVE_PASSWORD=... TRACTIVE_CLIENT_ID=... \
FIREBASE_PROJECT_ID=... \
docker compose up -d
```

| Variable         | Default  | Description                       |
| ---------------- | -------- | --------------------------------- |
| `SERVER_VERSION` | `latest` | Image tag to run, e.g. `0.1.0`    |
| `SERVER_PORT`    | `3000`   | Host port                         |
| `AUTH_ENABLED`   | `true`   | Can't be `false` in the container |

The other variables match the [server environment](#3-server-environment) table and are required. Migrations aren't run by the container. To build the image from your working copy instead: `docker compose up -d --build`.

## Releases

Releases are automated with [release-please](https://github.com/googleapis/release-please). Use [Conventional Commits](https://www.conventionalcommits.org) (`fix:`, `feat:`, `feat!:`). Merging to `main` releases only the packages whose folders changed, and a server release also publishes its Docker image.
