# FlowForge architecture

FlowForge is a durable workflow automation engine: a visual node-graph editor
(Next.js + TypeScript) in front of a Java 21 / Spring Boot execution engine
that persists every step, so runs survive crashes and restarts. Execution is
**at-least-once with idempotent effects** — not exactly-once delivery.

## Repository layout

```
flowforge-workflow-engine/
├── backend/                  Spring Boot 3 · Java 21 (Maven wrapper)
│   └── src/main/java/com/flowforge/
│       ├── config/           LimitsProperties, DATABASE_URL translation
│       ├── controller/       REST controllers (thin: HTTP in/out only)
│       ├── dto/              Request/response DTOs (Dtos)
│       ├── engine/           DAG validation, WorkflowEngine, NodeExecutor
│       ├── entity/           JPA entities
│       ├── exception/        ApiExceptionHandler (error responses)
│       ├── filter/           LimitsFilter (rate limit + payload cap)
│       ├── repository/       Spring Data JPA repositories
│       └── security/         JWT issue/verify, Spring Security config
├── frontend/                 Next.js 15 + TypeScript (App Router)
│   ├── app/                  Routes: landing, auth, dashboard, editor, runs, manual
│   ├── components/
│   │   ├── auth/             AuthForm
│   │   ├── editor/           FlowNode (React Flow node)
│   │   ├── landing/          ScrollLanding, Hero3D (Three.js + Matter.js)
│   │   └── layout/           Nav, BackendWarmup (free-tier wake-up)
│   └── lib/
│       ├── api.ts            Typed HTTP client (re-exports types + demo)
│       ├── types.ts          Shared API/domain types
│       └── demo.ts           Node palette metadata + demo workflow
├── docs/                     Architecture + development guides
├── .github/workflows/ci.yml  Backend tests + frontend build on push/PR
├── docker-compose.yml        Postgres + backend, resource-limited
├── render.yaml               Render Blueprint (backend alternative)
├── .env.example              Every env var, including all limits
└── (backend tests mirror packages: engine/, filter/, config/)
```

## Layering rules

Backend (dependencies point inward/downward only):

- `controller/` handles HTTP: auth context, validation, status codes. It
  delegates execution to `engine/` and persistence to `repository/`. It never
  contains workflow-execution logic.
- `engine/` is the service layer: DAG validation, scheduling, retries,
  branching, idempotency. It depends on `entity/`, `repository/`, and
  `config/` — never on `controller/` or `dto/`.
- `entity/` + `repository/` are the persistence layer (JPA + Spring Data).
- `dto/` is the wire format; entities are never serialized directly.
- `filter/`, `security/`, `exception/` are cross-cutting concerns.
- Known simplification: simple CRUD controllers talk to repositories
  directly instead of through a pass-through service class. That is
  deliberate for the MVP; add a service layer when a use case needs
  transactions or logic shared between controllers.

Frontend:

- `app/` routes compose components; feature components live under
  `components/<feature>/`; shared chrome under `components/layout/`.
- `lib/types.ts` holds types, `lib/api.ts` the HTTP client, `lib/demo.ts`
  demo data. Components import the client, not `fetch` directly.

## Durability model

- Every step execution is a persisted row with status, attempts, wake time,
  and an idempotency key per run + step.
- Delay nodes persist a wake time; the scheduler resumes them after restart.
- Side effects are unique-keyed (email outbox, recorded HTTP calls), so a
  retried step cannot double-send.
- Startup recovery re-queues stale `RUNNING` steps.

Limits (rate limits, payload caps, quotas, timeouts) are explicit and
configurable — see the limits table and pre-deploy checklist in the README.
