<div align="center">

```
███████╗██╗      ██████╗ ██╗    ██╗███████╗ ██████╗ ██████╗  ██████╗ ███████╗
██╔════╝██║     ██╔═══██╗██║    ██║██╔════╝██╔═══██╗██╔══██╗██╔════╝ ██╔════╝
█████╗  ██║     ██║   ██║██║ █╗ ██║█████╗  ██║   ██║██████╔╝██║  ███╗█████╗
██╔══╝  ██║     ██║   ██║██║███╗██║██╔══╝  ██║   ██║██╔══██╗██║   ██║██╔══╝
██║     ███████╗╚██████╔╝╚███╔███╔╝██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗
╚═╝     ╚══════╝ ╚═════╝  ╚══╝╚══╝ ╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝
```

### ⬠ Workflows that survive crashes.

**A durable workflow automation engine** — design automations in a visual
node-graph editor, and a Java engine executes them with retries, persisted
delays, branching and idempotent side effects. Kill the server mid-run:
the workflow resumes from the last completed step. Even two days later.

<br/>

[![Live Demo](https://img.shields.io/badge/▶_LIVE_DEMO-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://flowforge-neon-tau.vercel.app)
[![User Manual](https://img.shields.io/badge/📖_USER_MANUAL-161616?style=for-the-badge)](https://flowforge-neon-tau.vercel.app/manual)
[![CI](https://img.shields.io/github/actions/workflow/status/Arifcodes11/flowforge-workflow-engine/ci.yml?style=for-the-badge&label=CI&color=000000)](https://github.com/Arifcodes11/flowforge-workflow-engine/actions)

![Java 21](https://img.shields.io/badge/Java-21-000000?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot 3.4](https://img.shields.io/badge/Spring_Boot-3.4-161616?style=flat-square&logo=springboot&logoColor=white)
![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-161616?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-000000?style=flat-square&logo=postgresql&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-161616?style=flat-square&logo=threedotjs&logoColor=white)

> **Status: ~63% complete · live and smoke-tested.** Core engine, visual
> editor, auth and deployment work end-to-end. Migrations, monitoring,
> more nodes and real email delivery are on the roadmap below — nothing
> here pretends to be finished that isn't.
>
> ⏳ The live backend runs on a free tier and sleeps when idle — the first
> request can take ~1 minute to wake it. The landing page warms it up
> while you scroll.

</div>

---

## `> why_flowforge`

A mini Zapier / n8n with a Temporal-style heart. Most automation tools run
your workflow in memory and hope nothing crashes. FlowForge **journals every
step to the database**, so a crash, a deploy or a two-day delay is just a
pause — never a lost run.

| | |
|---|---|
| ⬠ **Durable execution** | Every step persisted. Crash mid-run → resume from the last completed step, finished steps never re-run |
| ⟳ **Retries that wait** | Capped exponential backoff + jitter, persisted — retry timers survive restarts |
| ◐ **Branching DAG** | Condition nodes with true/false edges, dead branches skipped, joins wait for all inputs |
| ⏱ **Delays up to 30 days** | `wake_at` in the database, not a thread sleeping in memory |
| 🔑 **Idempotent effects** | Unique-keyed email outbox + recorded HTTP calls — re-execution returns the stored result |
| 🛡 **Limits everywhere** | Rate limits, payload caps, SSRF guard, quotas — explicit, configurable, tested |

## `> see_it_crash`

```text
$ flowforge run demo
  ✓ trigger          0ms
  ✓ http.request     212ms   status 200
  ✓ if/else          true
  ✓ send.email       queued to outbox
  ◐ delay 2d         sleeping… wake_at persisted

$ kill -9 <backend>          # pull the plug

$ flowforge restart
  ✓ steps 1–4        restored from journal, not re-run
  ◐ delay 2d         still sleeping, timer intact
  → run resumes exactly where it stopped
```

Try it yourself: open the [live demo](https://flowforge-neon-tau.vercel.app),
register, hit **Load demo workflow → Run**, then read the
[user manual](https://flowforge-neon-tau.vercel.app/manual).

## `> stack`

| Layer | Tech |
|---|---|
| **Backend** | Java 21 (virtual threads) · Spring Boot 3.4 · Spring Security + JWT · Spring Data JPA |
| **Database** | PostgreSQL (Neon, live) · H2 file DB by default for zero-setup local runs |
| **Frontend** | Next.js 15 + TypeScript (App Router) · React Flow visual editor |
| **Motion** | Three.js pentagon hero · Matter.js physics playground · GSAP ScrollTrigger + Lenis |
| **Deploy** | Vercel Hobby + Render Free + Neon Free — **$0, no card**, limits checked before deploying |
| **Build** | Maven wrapper · npm · GitHub Actions CI (backend tests + frontend build) |

Monochrome terminal identity throughout: `#0a0a0a` background, white type,
JetBrains Mono labels, one pentagon motif from favicon to login card.

## `> architecture`

```mermaid
flowchart LR
    subgraph FE["⬠ Next.js + TypeScript"]
        Landing["Landing<br/>Three.js + Matter.js"]
        Editor["Visual editor<br/>React Flow"]
        RunView["Live run view<br/>bounded polling"]
    end
    subgraph BE["⬠ Spring Boot 3 · Java 21"]
        Limits["Limits filter<br/>rate limit + payload cap"]
        API["REST API<br/>JWT auth"]
        Engine["Durable engine<br/>DAG + bounded virtual-thread pools"]
        Sched["Scheduler<br/>due delays / retries / recovery"]
        Nodes["Node executors<br/>HTTP · email · condition · delay · summarize"]
    end
    DB[("PostgreSQL / H2<br/>workflows · versions · runs<br/>step executions · outbox")]
    Ext["External APIs<br/>(SSRF-guarded)"]

    Editor -->|save draft / publish / run| Limits --> API --> Engine
    RunView -->|poll run status| API
    Engine --> Nodes --> Ext
    Engine <--> DB
    Sched <--> DB
    Sched -->|resume| Engine
```

### How durability works

- A run snapshots the published definition; every node becomes a persisted
  `step_executions` row (`PENDING → RUNNING → SUCCEEDED / FAILED / SKIPPED / WAITING / RETRY_WAIT`).
- Ready branches run in parallel on a **bounded** virtual-thread pool;
  context variables merge after each batch and persist on the run.
- **Delay nodes** persist a `wake_at` timestamp. The scheduler finds due
  steps in the database and resumes the run — timers survive restarts.
- **Retries** persist `next_attempt_at` with capped exponential backoff + jitter.
- **Crash recovery:** on startup, steps left `RUNNING` by a dead process go
  back to `PENDING` and their runs resume. Finished steps never re-run.
- **Idempotent effects:** each step carries an idempotency key
  (`runId:nodeId`). Email inserts are unique-keyed in the outbox; HTTP calls
  are recorded, and a re-executed step returns the stored response instead
  of calling again (the key also goes out as an `Idempotency-Key` header).
- **Branching:** condition results activate `true`/`false` edges, dead-branch
  nodes become `SKIPPED`, joins wait for every incoming edge to resolve.
- **Neon-friendly scheduler:** the tick is in-memory and only queries the
  database when a timer is due, on startup, or hourly — so the free-tier
  database can scale to zero between workflow events instead of burning
  compute hours on polling.

> **Honest semantics:** execution is **at-least-once with idempotent
> effects**. True exactly-once delivery to external systems is impossible,
> and this README won't pretend otherwise.

## `> node_types`

| Node | Config | Behaviour |
|---|---|---|
| `trigger` | `triggerType` | Manual run or webhook start |
| `http.request` | `method`, `url`, `body`, `outputVariable` | Real HTTP call, SSRF-guarded, idempotent |
| `delay` | `seconds` | Durable timer persisted in DB (0s – 30 days) |
| `if/else` | `variable`, `operator`, `value` | `== != > < >= <= contains exists`, true/false handles |
| `set var` | `variable`, `value` | Transform with `{{templates}}` |
| `log` | `message` | Writes to the run log |
| `send.email` | `to`, `subject`, `body` | Queues into the persisted outbox, quota-limited |
| `ai.summarize` | `inputVariable`, `outputVariable` | **Local extractive summarizer — not an LLM**, labelled as such |

Every node also accepts `maxAttempts`, `retryBackoffMs` and
`failFirstAttempts` (deterministic failure injection for demos and tests).

**Honest scope:** no Kafka, Kubernetes, multi-tenancy, RBAC, plugin SDK or
real LLM in this MVP — those are roadmap items. Email goes to a persisted
outbox table, not fake SMTP; poll `email_outbox` for `QUEUED` rows, send via
your provider, mark `SENT`. A real LLM hooks into `NodeExecutor.summarize`
behind a `provider` config key with the key from the environment.

## `> quick_start`

Prerequisites: **JDK 21** and **Node.js 20+**. Maven is not needed — the
wrapper is included.

```bash
# terminal 1 — backend (H2 file DB, zero setup, data survives restarts)
cd backend
./mvnw spring-boot:run          # Windows: .\mvnw.cmd spring-boot:run
# health: http://localhost:8080/actuator/health

# terminal 2 — frontend
cd frontend
npm install
npm run dev
# open http://localhost:3000 → Get started → register → Load demo → Run
```

**Things to try**

1. Run the demo with input `{"amount": 250}` — the email node queues a
   message (Dashboard → Email outbox), the parallel delay branch finishes ~5s later.
2. **Kill the backend mid-delay and restart it** — the run resumes and completes.
3. Publish a change, then **Rollback** from the editor sidebar.
4. Webhook: `POST http://localhost:8080/api/webhooks/<token>` with a JSON
   body — fields become workflow variables.
5. Retry demo: set `"failFirstAttempts": 2, "maxAttempts": 3` on a node and
   watch it fail twice, then succeed.

```bash
# Postgres instead of H2
docker compose up --build       # Postgres + backend, resource-limited
# or: SPRING_PROFILES_ACTIVE=postgres ./mvnw spring-boot:run

# tests — 14 backend tests: branching, retry-then-succeed, delay
# persistence/resume, cycle rejection, idempotent outbox, limits suite
cd backend && ./mvnw test
```

## `> api`

All endpoints except auth, webhook and health need `Authorization: Bearer <JWT>`.

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register` · `/api/auth/login` | BCrypt passwords, JWT issued |
| GET/POST | `/api/workflows?limit=` | List (page-size capped) / create |
| GET/PUT/DELETE | `/api/workflows/{id}` | Draft CRUD |
| POST | `/api/workflows/{id}/publish` | Snapshot draft as a new version |
| GET | `/api/workflows/{id}/versions?limit=` | Version history |
| POST | `/api/workflows/{id}/rollback/{version}` | Restore a version |
| POST | `/api/workflows/{id}/run` | Manual run `{ "input": { ... } }` |
| GET | `/api/workflows/{id}/runs?limit=` | Runs for a workflow |
| POST | `/api/webhooks/{token}` | Public webhook trigger (published only) |
| GET | `/api/runs?limit=` · `/api/runs/{id}` | Run list / live detail with steps |
| POST | `/api/runs/{id}/cancel` · `/api/runs/{id}/retry` | Cancel / retry failed steps |
| GET | `/api/outbox?limit=` | Queued emails |
| GET | `/actuator/health` | Health |

**Schema:** `users` · `workflows` · `workflow_versions` · `workflow_runs` ·
`step_executions` · `email_outbox` · `http_call_records`, indexed on
owner/status/wake-time hot paths. Hibernate `ddl-auto: update` for now —
Flyway migrations are on the roadmap before production.

<details>
<summary><b><code>> limits</code></b> — every cap explicit, configurable, enforced</summary>

<br/>

Defaults live in `backend/src/main/resources/application.yml`
(env vars in `.env.example`) and are conservative on purpose.

| Limit | Default |
|---|---|
| API rate limit (per user/IP) | 300/min → 429 + `Retry-After` |
| Auth / webhook / run-start rate limits | 10/min · 60/min · 30/min |
| Max request body / workflow JSON | 256 KB / 128 KB → 413 |
| Max nodes / edges per workflow | 100 / 200 |
| List page size · max steps per run | 50 · 100 |
| Worker pool | 8 threads, queue 100, bounded run/step pools |
| Per-step timeout · run timeout | 30s · 7 days |
| Retries per node · backoff cap | 5 · 60s + jitter |
| Delay bounds | 0s – 30 days |
| Concurrent runs per user | 5 → 429 |
| HTTP SSRF guard | blocks loopback/private/link-local/metadata, http/https only, re-checked per redirect |
| HTTP timeouts / response / redirects | 5s connect, 10s read, 64 KB, 3 |
| Email quota | 100/user/day, 1 recipient |
| Password · JWT | 8–72 chars (BCrypt) · 24h expiry, prod fails fast without a strong `JWT_SECRET` |
| DB pool · run retention | Hikari max 10 · configurable, hourly cleanup |
| Frontend polling / autosave | 1.5s bounded polling, 10-min hard stop · 1.5s debounce |
| Three.js / Matter.js | DPR capped, pauses offscreen, reduced-motion fallback · 10-pill cap |

**Known caveats, documented not hidden:** rate limiting is in-memory per
instance (Redis for multi-instance is phase 2); client IP behind a proxy
needs trusted `X-Forwarded-For`; SSRF DNS checks leave a rebinding TOCTOU
residual risk — add egress filtering in production; JWT sits in
`localStorage` (production: httpOnly cookie + CSRF); request-size cap uses
`Content-Length`, with workflow-JSON and field caps bounding chunked bodies.

</details>

<details>
<summary><b><code>> deploy</code></b> — live on a $0, no-card stack, limits checked first</summary>

<br/>

**Deployment principle: check platform limits before deploying — no blind
deploys.** The live stack was chosen only after verifying each free tier's
caps, sleep behaviour and card requirements on the providers' own pages:

| Piece | Host | Trade-off accepted |
|---|---|---|
| Frontend | Vercel Hobby | 100 GB transfer/mo, personal use |
| Backend | Render Free (Singapore) | Sleeps after 15 min idle, ~1 min wake — timers fire late while asleep |
| Database | Neon Free Postgres (Singapore) | 1 GB, 100 CU-hours/mo, scale-to-zero — scheduler designed around it |

Without a card there is no verified always-on $0 backend; sleeping timers
are the honest price of free. The landing page fires a warm-up health
check on load so the backend wakes while a visitor scrolls.

**Deploy order:** database first (Neon pooled connection string →
`DATABASE_URL`, the backend translates it to JDBC itself) → backend
(`render.yaml` Blueprint, `SPRING_PROFILES_ACTIVE=prod,postgres`, strong
`JWT_SECRET`, `CORS_ORIGINS` placeholder) → frontend (Vercel, Root
Directory = `frontend`, `NEXT_PUBLIC_API_URL` = backend URL) → close the
CORS loop with the real origin → smoke test register → demo → run →
webhook → health.

Prod profile is hardened: fail-fast without a strong `JWT_SECRET`, only
`/actuator/health` exposed, H2 console off, no stack traces in errors.
Re-verify every free-tier number at deploy time — they change often.

</details>

## `> roadmap`

```text
[█████████████░░░░░░░] ~63%
```

- **Phase 2** — Flyway migrations · monitoring/error tracking · real SMTP
  sender for the outbox · Redis-backed rate limiting + scheduler locking ·
  httpOnly-cookie auth · Vue 3 admin dashboard on the same API
- **Phase 3** — multi-tenant workspaces + RBAC · encrypted secrets ·
  plugin SDK for node types · human-approval node · real LLM node with quotas
- **Phase 4** — Kafka/RabbitMQ dispatch · OpenTelemetry traces per run ·
  Kubernetes · published k6 load-test report

## `> layout`

```text
flowforge-workflow-engine/
├── backend/            Spring Boot 3 · Java 21 (Maven wrapper)
│   └── …/com/flowforge/
│       ├── config/     limits, DATABASE_URL translation
│       ├── controller/ REST controllers (thin HTTP layer)
│       ├── dto/        request/response DTOs
│       ├── engine/     DAG validation, WorkflowEngine, NodeExecutor
│       ├── entity/     JPA entities
│       ├── exception/  ApiExceptionHandler
│       ├── filter/     rate limit + payload cap
│       ├── repository/ Spring Data JPA
│       └── security/   JWT + Spring Security
├── frontend/           Next.js 15 + TypeScript
│   ├── app/            landing · auth · dashboard · editor · run view · manual
│   ├── components/     auth/ editor/ landing/ layout/ (feature-grouped)
│   └── lib/            api client · types · demo
├── docs/               ARCHITECTURE.md + DEVELOPMENT.md
├── .github/workflows/  CI: backend tests + frontend build
├── docker-compose.yml  Postgres + backend, resource-limited
├── render.yaml         Render Blueprint (free tier sleeps)
└── .env.example        every env var, including all limits
```

<div align="center">

⬠

**Built by [Mohd Arif](https://github.com/Arifcodes11)** — Java Backend Engineer

`> workflows_that_survive_crashes: true`

</div>
