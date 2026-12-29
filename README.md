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

**A durable workflow engine** — build automations in a visual editor, kill
the server mid-run, and the workflow resumes exactly where it stopped.

[![Live Demo](https://img.shields.io/badge/▶_LIVE_DEMO-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://flowforge-neon-tau.vercel.app)
[![User Manual](https://img.shields.io/badge/📖_USER_MANUAL-161616?style=for-the-badge)](https://flowforge-neon-tau.vercel.app/manual)
[![CI](https://img.shields.io/github/actions/workflow/status/Arifcodes11/flowforge-workflow-engine/ci.yml?style=for-the-badge&label=CI&color=000000)](https://github.com/Arifcodes11/flowforge-workflow-engine/actions)

![Java 21](https://img.shields.io/badge/Java-21-000000?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4-161616?style=flat-square&logo=springboot&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-161616?style=flat-square&logo=postgresql&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)

</div>

## `> see_it_crash`

```text
  ✓ http.request   212ms · 200      ✓ send.email   queued
  ◐ delay 2d       sleeping… wake_at persisted in the DB

$ kill -9 <backend>                 # pull the plug

$ restart → steps restored from journal, never re-run,
            delay timer intact, run resumes where it stopped
```

## `> why`

- ⬠ **Durable** — every step journaled to Postgres; a crash is just a pause
- ⟳ **Retries + delays** — backoff with jitter, timers up to 30 days, survive restarts
- ◐ **Branching DAG** — true/false edges, dead branches skipped, parallel joins
- 🔑 **Idempotent effects** — at-least-once execution, side effects never duplicated
- 🛡 **Limits everywhere** — rate limits, payload caps, SSRF guard, quotas
- 🎛 **8 node types** — trigger · http · delay · condition · transform · log · email · summarize

**Stack** — Java 21 · Spring Boot · Postgres (Neon) · Next.js + TypeScript ·
React Flow editor · Three.js / Matter.js / GSAP landing. Live free on
Vercel + Render + Neon (backend sleeps when idle, first hit ~1 min).

## `> quick_start`

```bash
cd backend  && ./mvnw spring-boot:run     # JDK 21 · H2, zero setup
cd frontend && npm install && npm run dev # Node 20+ → localhost:3000
```

Register → **Load demo → Run** → kill the backend mid-delay → restart it →
watch the run finish. Full guide: [user manual](https://flowforge-neon-tau.vercel.app/manual).

## `> layout`

```text
backend/    Spring Boot engine — config · controller · dto · engine ·
            entity · exception · filter · repository · security
frontend/   Next.js app — landing · auth · dashboard · editor · manual
docs/       ARCHITECTURE.md · DEVELOPMENT.md
```

## `> status`

`[█████████████░░░░░░░] ~63%` — engine, editor, auth and live deploy work
end-to-end. Next: DB migrations, monitoring, more nodes, real email delivery.
Details: [architecture](docs/ARCHITECTURE.md) · [development](docs/DEVELOPMENT.md) · [manual](https://flowforge-neon-tau.vercel.app/manual)

---

<div align="center">

**Built by [Mohd Arif](https://github.com/Arifcodes11)** — Software Engineer

⬠ *a crash is just a pause*

</div>
