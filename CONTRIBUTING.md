# Contributing to FlowForge

FlowForge is an ongoing project (see the status banner in the README).
Contributions, issues, and suggestions are welcome.

## Ground rules

- **Check limits everywhere before deploying.** No blind deploys: verify
  rate limits, payload/execution quotas, and platform free-tier limits first.
  The README has the limits table and the pre-deploy checklist.
- **No behavior changes hidden inside refactors.** Structure cleanups must
  keep the API and execution semantics identical, with tests passing.
- **Honest scope.** Don't claim features that don't exist (no fake LLM, no
  fake SMTP). Label local/stand-in implementations clearly.
- **Secrets never go in git.** Use `.env.example` placeholders only.

## Development setup

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for how to run and test the
backend and frontend, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for
the layering rules.

## Before opening a pull request

1. Backend: `cd backend && ./mvnw test` — all tests pass.
2. Frontend: `cd frontend && npm run build` — build passes.
3. Keep changes focused; describe what changed and why.
4. If you add a limit, config knob, or env var, document it in the README
   limits table and `.env.example`.
