# Developing FlowForge

## Prerequisites

- Java 21 (Temurin recommended) — the Maven wrapper downloads Maven itself.
- Node.js 22 + npm for the frontend.
- Optional: Docker, if you want PostgreSQL via `docker-compose.yml`.
  By default the backend uses an H2 file database, so zero setup works.

## Run locally

Backend (http://localhost:8080):

```bash
cd backend
./mvnw spring-boot:run
```

Frontend (http://localhost:3000):

```bash
cd frontend
npm install
npm run dev
```

Copy `.env.example` values into your environment as needed; every limit and
knob is documented there and in the README.

## Test and build

```bash
cd backend && ./mvnw test      # backend test suite
cd frontend && npm run build   # production build, all routes
```

CI (`.github/workflows/ci.yml`) runs exactly these two checks on every push
to `main` and every pull request. It uses no secrets.

## Conventions

- Follow the layering rules in [ARCHITECTURE.md](ARCHITECTURE.md).
- `.editorconfig` / `.gitattributes` define formatting and line endings
  (LF everywhere; `mvnw` must stay LF or it breaks on Linux).
- Never commit secrets; `.env.example` placeholders only.
- Before any deployment: check limits everywhere (README checklist).
  No blind deploys, no paid upgrades without the owner's approval.
