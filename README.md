# FlowForge — durable workflow automation engine

> **Status: Ongoing — ~60% complete, live demo deployed.** This project is
> actively being built and will take a few more weeks to complete. The core
> engine, visual editor, auth and live deployment work and are smoke-tested;
> database migrations, monitoring, more nodes/features and polish remain.
>
> **Live:** https://flowforge-neon-tau.vercel.app ·
> **User manual:** https://flowforge-neon-tau.vercel.app/manual ·
> **Backend:** https://flowforge-backend-pt85.onrender.com (free tier, sleeps
> when idle — first request can take ~1 minute)

A mini Zapier / n8n with a Temporal-style heart: design automations in a visual
node-graph editor, and a Java engine executes them **durably** — with retries,
persisted delays, branching, and idempotent side effects. If the server crashes
mid-workflow, the run resumes from the last completed step instead of starting over.

Monochrome terminal-flavoured UI, fully responsive, with a Three.js hero and
Matter.js physics strip on the landing page.

> **Deployment principle: check platform limits before deploying — no blind deploys.**
> Live free/no-card stack: Vercel Hobby (frontend) + Render Free (backend,
> Singapore, sleeps after idle) + Neon Free Postgres (Singapore). Every limit
> below is explicit and configurable.

---

## Stack

| Layer | Tech |
|---|---|
| Backend | Java 21 (virtual threads), Spring Boot 3.4, Spring Security + JWT, Spring Data JPA |
| Database | H2 file DB by default (zero setup) · PostgreSQL profile + docker-compose |
| Frontend | Next.js 15 + TypeScript (App Router), React Flow (`@xyflow/react`) |
| Visuals | Three.js (hero node-globe), Matter.js (physics node chips) |
| Build | Maven wrapper (`./mvnw`, no Maven install needed), npm |

**Why no Vue?** Next.js is React-based; forcing Vue into the same app is bad
architecture. A Vue 3 admin dashboard against the same Java API is a clean
phase-2 option (see Roadmap).

**Honest scope.** This MVP does **not** include Kafka, Kubernetes, multi-tenancy,
RBAC, a plugin SDK, or a real LLM. Those are roadmap items, listed as such below.
The "AI summarize" node is a **local extractive summarizer** (sentence scoring),
clearly labelled in the UI — with a documented hook to swap in a real provider.
Email goes to a **persisted outbox table**, not fake SMTP. Execution is
**at-least-once with idempotent effects** — true exactly-once delivery to external
systems is impossible, and this README won't pretend otherwise.

---

## Quick start (VS Code on Windows)

Prerequisites: **JDK 21** and **Node.js 20+**. Maven is *not* needed (wrapper included).

### 1. Backend (terminal 1)

```powershell
cd flowforge-workflow-engine\backend
.\mvnw.cmd spring-boot:run
```

Wait for `Started FlowForgeApplication`. Health check: http://localhost:8080/actuator/health

The default profile uses an H2 file database in `backend\data\` — zero setup,
data survives restarts (that's what makes delays/retries durable locally).

### 2. Frontend (terminal 2)

```powershell
cd flowforge-workflow-engine\frontend
npm install
npm run dev
```

Open http://localhost:3000 → **Get started** → register → **Load demo workflow** →
**▶ Run**. Watch the nodes light up in the live run view.

### Demo walkthrough

The demo workflow is: `trigger → HTTP (public API) → condition (status == 200?) →
email outbox / log`, plus a parallel `delay 5s → log` branch.

Things to try:

1. **Run it** with input `{"amount": 250}` — the email node queues a message
   (see Dashboard → Email outbox) and the delay branch finishes ~5s later.
2. **Kill the backend mid-delay** and restart it — the run resumes and completes.
   That is durable execution.
3. **Publish** a change, then use **Rollback** in the editor sidebar.
4. **Webhook**: after publishing, `POST http://localhost:8080/api/webhooks/<token>`
   with a JSON body — fields become workflow variables.
5. **Retry demo**: set a node's config `"failFirstAttempts": 2, "maxAttempts": 3,
   "retryBackoffMs": 500` and watch it fail twice, then succeed.

### Postgres instead of H2

```powershell
docker compose up --build        # from the project root; Postgres + backend with resource limits
# or, with your own Postgres:
cd backend
$env:SPRING_PROFILES_ACTIVE="postgres"
.\mvnw.cmd spring-boot:run
```

### Tests

```powershell
cd backend
.\mvnw.cmd test
```

11 tests: condition branching, retry-then-succeed, delay persistence/resume,
cycle rejection, idempotent email outbox, set-variable + summarize, and the
limits suite (429 rate limiting, too-many-nodes, retry cap, delay bounds, SSRF).

---

## Architecture

```mermaid
flowchart LR
    subgraph FE["Next.js + TypeScript"]
        Landing["Landing<br/>Three.js + Matter.js"]
        Editor["Visual editor<br/>React Flow"]
        RunView["Live run view<br/>bounded polling"]
    end
    subgraph BE["Spring Boot 3 · Java 21"]
        Limits["Limits filter<br/>rate limit + payload cap"]
        API["REST API<br/>JWT auth"]
        Engine["Durable engine<br/>DAG + bounded virtual-thread pools"]
        Sched["Scheduler poller<br/>due delays / retries / recovery"]
        Nodes["Node executors<br/>HTTP · email outbox · condition · delay · summarize"]
    end
    DB[("H2 file / PostgreSQL<br/>workflows · versions · runs<br/>step executions · outbox")]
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
  `step_executions` row (`PENDING → RUNNING → SUCCEEDED/FAILED/SKIPPED/WAITING/RETRY_WAIT`).
- Ready branches execute in parallel on a **bounded** virtual-thread pool;
  context variables are merged after each batch and persisted on the run.
- **Delay nodes** persist a `wake_at` timestamp. A scheduler poller (default 1s)
  finds due steps in the database and resumes the run — timers survive restarts.
- **Retries** persist `next_attempt_at` with capped exponential backoff + jitter.
- **Crash recovery**: on startup, steps left `RUNNING` by a dead process go back
  to `PENDING` and their runs resume. Finished steps are never re-run.
- **Idempotent effects**: each step has an idempotency key (`runId:nodeId`).
  Email inserts are unique-keyed in the outbox; HTTP calls are recorded and a
  re-executed step returns the stored response instead of calling again
  (the key is also sent as an `Idempotency-Key` header).
- **Branching**: condition nodes store their boolean result; edges labelled
  `true`/`false` activate accordingly, dead-branch nodes become `SKIPPED`,
  joins wait for all incoming edges to resolve.

### Node types

| Type | Config | Behaviour |
|---|---|---|
| `trigger` | `triggerType` | Manual run or webhook start |
| `http` | `method`, `url`, `body`, `outputVariable`, `statusVariable` | Real HTTP call, SSRF-guarded, idempotent |
| `delay` | `seconds` | Durable timer persisted in DB |
| `condition` | `variable`, `operator`, `value` | `== != > < >= <= contains exists`; true/false handles |
| `setVariable` | `variable`, `value` | Transform; supports `{{templates}}` |
| `log` | `message` | Writes to the run log |
| `email` | `to`, `subject`, `body` | Queues into persisted outbox (quota-limited) |
| `summarize` | `inputVariable`/`text`, `outputVariable`, `maxSentences` | Local extractive summary — **not an LLM** |

Any node also accepts `maxAttempts`, `retryBackoffMs`, and `failFirstAttempts`
(deterministic failure injection for demos/tests).

**Wiring real email:** poll `email_outbox` for `QUEUED` rows, send via your SMTP
provider (Spring Mail / SES / Resend…), mark `SENT`. Check the provider's sending
limits first — see the checklist.

**Wiring a real LLM:** in `NodeExecutor.summarize`, branch on a `provider` config
key and call your model API with a key from the environment. Watch token/cost
limits and add a per-user quota before shipping it.

---

## API

All endpoints except auth/webhook/health need `Authorization: Bearer <JWT>`.

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register` · `/api/auth/login` | BCrypt passwords, JWT issued |
| GET/POST | `/api/workflows?limit=` | List (page-size capped) / create |
| GET/PUT/DELETE | `/api/workflows/{id}` | Draft CRUD |
| POST | `/api/workflows/{id}/publish` | Snapshot draft as new version |
| GET | `/api/workflows/{id}/versions?limit=` | Version history |
| POST | `/api/workflows/{id}/rollback/{version}` | Restore a version |
| POST | `/api/workflows/{id}/run` | Manual run `{ "input": { ... } }` |
| GET | `/api/workflows/{id}/runs?limit=` | Runs for a workflow |
| POST | `/api/webhooks/{token}` | Public webhook trigger (published only) |
| GET | `/api/runs?limit=` · `/api/runs/{id}` | Run list / live detail with steps |
| POST | `/api/runs/{id}/cancel` · `/api/runs/{id}/retry` | Cancel / retry failed steps |
| GET | `/api/outbox?limit=` | Queued emails |
| GET | `/actuator/health` | Health |

### Database schema (summary)

`users` · `workflows` (draft + published definition, version, webhook token) ·
`workflow_versions` · `workflow_runs` (definition snapshot, context JSON, status) ·
`step_executions` (status, attempts, wake/retry times, idempotency key, output/log) ·
`email_outbox` (unique idempotency key) · `http_call_records` (unique idempotency key).
Indexes on owner/status/wake-time hot paths. Schema is managed by Hibernate
`ddl-auto: update` for the MVP — switch to Flyway migrations before production.

---

## Limits

Every limit is configurable in `backend/src/main/resources/application.yml`
(env vars in `.env.example`). Defaults are conservative on purpose.

| Limit | Default | Enforced | Tested |
|---|---|---|---|
| General API rate limit (per user/IP) | 300/min → 429 + `Retry-After` | ✅ token bucket | — |
| Auth rate limit (per IP) | 10/min | ✅ | ✅ 429 test |
| Webhook rate limit | 60/min | ✅ | — |
| Run-start rate limit | 30/min | ✅ | — |
| Max request body | 256 KB → 413 | ✅ | — |
| Max workflow JSON | 128 KB → 413 | ✅ | — |
| Max nodes / edges per workflow | 100 / 200 | ✅ | ✅ nodes test |
| Field caps (name/description/config values) | 120 / 500 / 10k chars | ✅ | — |
| List page size | max 50 | ✅ clamped | — |
| Max steps per run | 100 | ✅ | — |
| Worker pool + queue | 8 threads, queue 100, separate run/step pools | ✅ bounded; queue-full runs stay persisted and resume via scheduler | — |
| Per-step timeout | 30s | ✅ | — |
| Overall run timeout | 7 days | ✅ | — |
| Max retries per node | cap 5 | ✅ | ✅ validation test |
| Retry backoff | exponential, capped 60s + jitter | ✅ | ✅ retry test |
| Delay bounds | 0s – 30 days | ✅ | ✅ bounds test |
| Max concurrent runs per user | 5 → 429 | ✅ | — |
| HTTP SSRF protection | blocks loopback/private/link-local/metadata IPs, http/https only, re-checked per redirect | ✅ | ✅ SSRF test |
| HTTP timeouts / response size / redirects | 5s connect, 10s read, 64 KB, 3 redirects | ✅ | — |
| Email quota | 100/user/day, 1 recipient, subject/body caps | ✅ | — |
| Password policy | 8–72 chars (BCrypt) | ✅ | — |
| Login throttling | auth rate limit above | ✅ | ✅ |
| JWT expiry / secret | 24h (max 72h); **prod profile fails fast without a strong `JWT_SECRET`** | ✅ | — |
| DB connection pool | Hikari max 10 | ✅ | — |
| Run/log retention | `run-retention-days` (0 = keep forever; hourly cleanup when set) | ✅ | — |
| Frontend run polling | 1.5s interval, stops on terminal state, hard stop at 10 min | ✅ | — |
| Frontend autosave | debounced 1.5s | ✅ | — |
| Three.js | DPR capped (≤2, ≤1.5 mobile), pauses when hidden/offscreen, reduced-motion static frame | ✅ | — |
| Matter.js | fixed 10-body cap, reduced-motion static layout | ✅ | — |
| Docker | CPU/memory limits + healthchecks (backend & Postgres), JVM `MaxRAMPercentage=75` | ✅ compose file | — |

Known limit caveats (documented, not hidden):

- Rate limiting is **in-memory per instance**. Multiple backend instances need a
  shared store (Redis) — phase 2.
- Client IP identity behind a proxy needs trusted `X-Forwarded-For` configuration.
- SSRF checks resolve DNS before connecting; DNS-rebinding TOCTOU is a residual
  risk — add network egress filtering in production.
- JWT is stored in `localStorage` in the frontend (simple, XSS-readable).
  Production: httpOnly cookie + CSRF protection.
- Request-size cap uses `Content-Length`; workflow-JSON and field caps bound
  chunked bodies for the endpoints that matter.

---

## Before you deploy: check limits

**Do not deploy until every box is checked against the provider's current docs.**
Free tiers change often — verify numbers at deploy time. Numbers checked
2026-12-18 from official pages are in the Deploy section below.

**Frontend host (e.g. Vercel)**
- [ ] Build minutes / build timeout, bandwidth, function invocations & duration
- [ ] Whether SSR/API routes count against function limits (this app is mostly static + client calls)
- [ ] `NEXT_PUBLIC_API_URL` points at the real backend; CORS origin updated

**Backend host (e.g. Render / Railway / Fly.io)**
- [ ] **Sleep/cold-start behaviour** — if the instance sleeps, delay nodes and the
      scheduler pause with it; durable timers need an always-on process or an
      external scheduler hitting a resume endpoint
- [ ] CPU/RAM, instance hours, deploy/build limits, log retention
- [ ] Outbound HTTP allowed (HTTP nodes), egress bandwidth
- [ ] WebSocket support if you add live push later (MVP uses bounded polling)
- [ ] `SPRING_PROFILES_ACTIVE=prod,postgres` and a strong `JWT_SECRET` set
- [ ] Worker threads / pool sizes fit the instance size; heap bound respected

**Database (e.g. Neon / Supabase Postgres)**
- [ ] Storage cap, **connection limit** (set `DB_POOL_SIZE` below it, mind other clients)
- [ ] Compute hours / auto-suspend behaviour vs. the scheduler poller
- [ ] Backup/retention; set `LIMIT_RUN_RETENTION_DAYS` so runs/logs don't grow forever

**Email / AI providers (when wired)**
- [ ] Sending quota per day, domain verification, bounce handling
- [ ] LLM token/cost limits + per-user quota before enabling an AI node

**General**
- [ ] Rate limits tuned for real traffic; Redis-backed limiting if >1 instance
- [ ] HTTPS everywhere, webhook tokens treated as secrets, secrets only in env vars
- [ ] Flyway migrations instead of Hibernate `ddl-auto: update`
- [ ] Load test (k6) the run-start and webhook endpoints; publish the report

---

## Deploy (after checking limits)

**Not deployed yet — by design.** Vercel can only host the frontend; the Java
backend needs an always-on container host because the scheduler fires durable
delay/retry timers. A sleeping backend means timers fire late, in a catch-up
burst, only when someone visits.

### Limits checked 2026-12-18 (official provider pages)

| Provider | What matters for FlowForge |
|---|---|
| Vercel Hobby | 100 GB transfer/mo, 1M function invocations, 300s max function duration, 1 concurrent build. **Personal/non-commercial use only.** Fine for this frontend (API calls go browser → backend). Sources: vercel.com/pricing, vercel.com/docs/plans/hobby, vercel.com/docs/limits |
| Fly.io Free | $5/mo free usage (card required; overage is **billed**, not hard-stopped). `shared-cpu-1x` 512 MB always-on = $3.69/mo list in iad/ewr, inside the $5. Only checked option that is genuinely always-on at $0. Sources: fly.io/pricing, docs.fly.io/about/pricing |
| Render Free | Web service **spins down after 15 min idle**, ~1 min spin-up, 512 MB / 0.1 CPU, 750 free hours/mo. Free Postgres: 1 GB, **expires 30 days after creation**. Sleeping = late timers. Source: render.com/docs/free |
| Railway Free | $5/mo usage credit, no card; services sleep after 5–10 min without outbound traffic; a 512 MB JVM 24/7 eats essentially the whole credit before CPU/egress. Hobby is $5/mo incl. $5 usage. Sources: docs.railway.com/pricing/free-plan, docs.railway.com/pricing |
| Neon Free Postgres | 1 GB/project, 100 CU-hours/mo, scale-to-zero after 5 idle min (**cannot disable on Free**), pooled connections via `-pooler` hostname. Sources: neon.com/docs/introduction/plans, neon.com/docs/connect/connection-pooling |
| Supabase Free | 500 MB DB, **paused after 1 week inactivity** (manual resume — fatal for unattended timers), 60 direct connections. Sources: supabase.com/pricing, supabase.com/docs/guides/platform/compute-and-disk |

Unverified in that check: Vercel monthly build-minutes number, Render paid
instance prices, Railway/Fly wake delays. Re-verify all numbers at deploy time;
free tiers change often.

**Neon compute trap, and the fix already in the code:** if the scheduler
polled Postgres every second/minute, Neon compute would never idle 5 minutes
and would burn ~186 CU-hours/mo against the 100 allowance, suspending
mid-month. FlowForge's scheduler tick is in-memory: it only queries the DB
when a known timer is due, on startup, or on an hourly reconciliation
(`SCHEDULER_RECONCILE_MS`). Neon can scale to zero between workflow events.

### Recommended $0 stack

**Vercel Hobby (frontend) + Fly.io Free 512 MB always-on (backend) + Neon
Free (Postgres).** Cheapest always-on upgrade: stay on Fly, 1 GB Machine
$6.70/mo list (2026-12-18), or Railway Hobby $5/mo (real bill likely above
$5 for an always-on JVM). Without a card there is no verified always-on $0
backend; Render/Railway free means sleeping timers.

### Exact deploy order

1. **Database first (Neon):** create project + database `flowforge`, copy the
   **pooled** connection string (`-pooler` hostname, `?sslmode=require`).
   That is your `DATABASE_URL` — the backend translates it to JDBC itself.
2. **Backend (Fly.io):** from `backend/` (config is `backend/fly.toml`,
   `auto_stop_machines = "off"`, 512 MB):
   `fly launch --no-deploy` (unique app name, region iad/ewr, **no** Fly
   Postgres), then set secrets and deploy:
   `fly secrets set DATABASE_URL="postgresql://…?sslmode=require" JWT_SECRET="$(openssl rand -hex 32)" CORS_ORIGINS="https://placeholder.vercel.app"`
   then `fly deploy`. Verify `https://<app>.fly.dev/actuator/health` is UP.
   (Render alternative: `render.yaml` Blueprint at repo root; set
   `DATABASE_URL` + `CORS_ORIGINS` when prompted. Remember it sleeps.)
3. **Frontend (Vercel):** import the repo, **Root Directory = `frontend`**,
   env var `NEXT_PUBLIC_API_URL=https://<app>.fly.dev`, deploy.
4. **Close the CORS loop:** set backend `CORS_ORIGINS` to the real Vercel
   origin (no trailing slash) and redeploy/restart the backend.
5. **Smoke test:** register → Load demo → Run → nodes light up, delay branch
   completes, email lands in outbox → trigger the webhook URL → check
   `/actuator/health`. Then set billing alerts on Fly before sharing the link.

Prod profile is already hardened: fail-fast without a strong `JWT_SECRET`,
only `/actuator/health` exposed, H2 console off, no stack traces in errors.


## Roadmap (not built — honest list)

1. **Phase 2:** Redis-backed distributed rate limiting + scheduler locking for
   multi-instance workers; Vue 3 admin dashboard; Flyway migrations;
   httpOnly-cookie auth; real SMTP sender for the outbox.
2. **Phase 3:** Multi-tenant workspaces + RBAC, encrypted secrets storage,
   plugin SDK for node types, human-in-the-loop approval node, real LLM node
   (Spring AI / LangChain4j) with quotas.
3. **Phase 4:** Kafka/RabbitMQ dispatch, fair scheduling + per-tenant quotas,
   OpenTelemetry traces per run, Kubernetes deployment, k6 load-test report.

## Project layout

```
flowforge-workflow-engine/
├── backend/                 Spring Boot 3 · Java 21 (Maven wrapper)
│   └── src/main/java/com/flowforge/
│       ├── config/          LimitsProperties, DATABASE_URL translation
│       ├── controller/      REST controllers (thin HTTP layer)
│       ├── dto/             request/response DTOs
│       ├── engine/          Definition (DAG validation), WorkflowEngine, NodeExecutor
│       ├── entity/          JPA entities
│       ├── exception/       ApiExceptionHandler
│       ├── filter/          LimitsFilter (rate limit + payload cap)
│       ├── repository/      Spring Data JPA repositories
│       └── security/        JWT issue/verify, Spring Security config
├── frontend/                Next.js 15 + TypeScript
│   ├── app/                 landing, auth, dashboard, editor, live run view
│   ├── components/          auth/ editor/ landing/ (Three.js + Matter.js) layout/
│   └── lib/                 api.ts client · types.ts · demo.ts
├── docs/                    ARCHITECTURE.md + DEVELOPMENT.md
├── .github/workflows/ci.yml backend tests + frontend build
├── docker-compose.yml       Postgres + backend, resource-limited, healthchecked
├── render.yaml              Render Blueprint (backend alternative; free tier sleeps)
├── backend/fly.toml         Fly.io always-on backend config (recommended $0 host)
├── backend/Dockerfile       Multi-stage Java 21, non-root, healthcheck, bounded heap
├── frontend/vercel.json     Vercel frontend config (Root Directory = frontend)
└── .env.example             every env var, including all limits
```
