import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "FlowForge user manual — what it is and how to use it",
  description:
    "FlowForge user manual: quick start, visual builder nodes, triggers and webhooks, durability, runs, outbox, API overview, limits and troubleshooting.",
};

const NODES: [string, string, string][] = [
  ["Trigger", "trigger", "Starts a run, manually from the editor or through the workflow's webhook URL. Every workflow needs exactly one entry point."],
  ["HTTP request", "http", "Calls an external API (GET/POST/…). Stores the response body and status code into variables for later nodes. Private/internal addresses are blocked (SSRF protection)."],
  ["Condition if/else", "condition", "Compares a variable (==, !=, >, <, >=, <=) and follows the true or false edge. The branch that is not taken is marked SKIPPED."],
  ["Delay / wait", "delay", "Pauses the run for a set number of seconds. The wake-up time is stored in the database, so the run survives restarts — even days later."],
  ["Set variable", "setVariable", "Creates or transforms a value in the run context, e.g. amount = 250, so later nodes can use {{amount}}."],
  ["Log", "log", "Writes a message (with {{templates}}) into the run log. Best first debugging tool."],
  ["Send email", "email", "Queues an email into the persisted outbox (Dashboard → Email outbox). It is stored durably, not sent through fake SMTP."],
  ["AI summarize", "summarize", "Local extractive summarizer: picks the most important sentences from a text variable. Honest label — it is not an LLM."],
];

const API: [string, string][] = [
  ["POST /api/auth/register · /login", "Create account / sign in, returns a JWT (24h)."],
  ["GET · POST /api/workflows", "List / create workflows."],
  ["GET · PUT · DELETE /api/workflows/{id}", "Read, autosave draft, delete."],
  ["POST /api/workflows/{id}/publish", "Snapshot the draft as a published version."],
  ["GET /api/workflows/{id}/versions", "Version history."],
  ["POST /api/workflows/{id}/rollback/{version}", "Restore an older published version."],
  ["POST /api/workflows/{id}/run", "Start a manual run with a JSON input."],
  ["POST /api/webhooks/{token}", "Start a run from outside using the workflow's webhook token."],
  ["GET /api/runs · /api/runs/{id}", "Run list and per-step detail."],
  ["POST /api/runs/{id}/cancel · /retry", "Cancel a waiting run / retry a failed one."],
  ["GET /api/outbox", "Queued emails from email nodes."],
  ["GET /actuator/health", "Backend health (UP when live)."],
];

const FAQ: [string, string][] = [
  ["First login or run takes ~1 minute. Broken?", "No — the free backend sleeps after idle and cold-starts in about a minute. Wait and retry once; after that it is fast. Delay timers can also fire late while it sleeps."],
  ["My email never arrived in my inbox.", "By design for now: email nodes queue into the persisted outbox (Dashboard → Email outbox, status QUEUED). Real SMTP delivery is on the roadmap; nothing is silently faked."],
  ["A step shows SKIPPED.", "That is the condition branch that was not taken. The other branch ran — check the condition variable in the run detail."],
  ["Run is WAITING for a long time.", "A delay node is sleeping until its stored wake time, or a retry is backing off. Open the run to see wakeAt / next attempt. You can cancel it from the run page."],
  ["HTTP node failed / blocked.", "Only public http/https URLs are allowed; loopback, private and cloud-metadata addresses are blocked for safety. Check the URL, method, and the step error in the run detail."],
  ["I edited the workflow but the run used the old version.", "Runs execute the published version. Press Publish after editing, then Run. Draft autosave alone does not change what runs."],
  ["Is this production-ready?", "It is a flagship portfolio project at roughly 60% — core engine, editor, auth and live deployment work and are smoke-tested. Migrations, monitoring, more nodes and polish are the remaining 40%."],
];

export default function ManualPage() {
  return (
    <div className="manual-page">
      <div className="manual-dots" aria-hidden="true" />
      <div className="manual-wrap">
        <p className="lp-eyebrow"><span className="lp-dot" /> USER MANUAL · FLOWFORGE</p>
        <h1 className="manual-h1">What is FlowForge,<br />and how do I use it?</h1>
        <p className="manual-lead">
          FlowForge is a durable workflow automation engine — a mini Zapier/n8n with a
          Temporal-style heart. You draw an automation as a graph of nodes; a Java 21 +
          Spring Boot engine executes it durably: every step is journaled in Postgres,
          retries back off, delays survive restarts, and side effects are idempotent.
          If the server crashes mid-run, the run resumes from the last completed step —
          never from zero.
        </p>
        <div className="manual-cta">
          <Link href="/register" className="btn">Try the live demo</Link>
          <a href="https://github.com/Arifcodes11/flowforge-workflow-engine" target="_blank" rel="noreferrer" className="btn btn-ghost">View on GitHub</a>
        </div>
        <p className="manual-note mono">status: ongoing · ~60% complete · free-tier demo (backend sleeps when idle)</p>

        <nav className="manual-toc" aria-label="Manual contents">
          {["quick-start","builder","nodes","triggers","runs","durability","api","faq"].map((id) => (
            <a key={id} href={`#${id}`}>{id.replace("-", " ")}</a>
          ))}
        </nav>

        <section id="quick-start" className="manual-section">
          <h2>01 · Quick start (2 minutes)</h2>
          <ol className="manual-steps">
            <li><strong>Register</strong> — <Link href="/register">create an account</Link> (name, email, password 8+ chars). First request may take ~1 minute while the free backend wakes.</li>
            <li><strong>Load demo</strong> — on the <Link href="/dashboard">dashboard</Link>, press <em>Load demo workflow</em>. It builds: trigger → HTTP call → condition → email/log, plus a parallel 5-second durable delay, and publishes it for you.</li>
            <li><strong>Publish</strong> — for your own workflows, editing autosaves a draft; press <em>Publish</em> to snapshot the version that runs.</li>
            <li><strong>Run</strong> — press <em>Run</em> in the editor (try input <code>{`{"amount": 250}`}</code>). You land on the live run view.</li>
            <li><strong>Watch</strong> — nodes tick off step by step; the delay branch finishes ~5s later; the email appears in Dashboard → Email outbox as QUEUED.</li>
          </ol>
        </section>

        <section id="builder" className="manual-section">
          <h2>02 · The visual builder</h2>
          <p>Open any workflow from the dashboard. Left palette adds nodes; drag to move, drag from a node's handle to connect edges. Condition nodes have separate <strong>true</strong> / <strong>false</strong> handles. Click a node to edit its config on the right — name, URL, variable, seconds, message. Use <code>{`{{variable}}`}</code> templates in log/email/set-variable values to inject run data. Drafts autosave; Publish creates a version you can roll back to from version history. The editor shows the workflow's webhook URL for external triggers.</p>
        </section>

        <section id="nodes" className="manual-section">
          <h2>03 · Node types</h2>
          <div className="manual-grid">
            {NODES.map(([name, type, desc]) => (
              <article className="manual-card" key={type}>
                <span className="lp-pill lp-pill-action">{type}</span>
                <h3>{name}</h3><p>{desc}</p>
              </article>
            ))}
          </div>
          <p className="muted">Retry: HTTP and email nodes accept max attempts (up to 5) with capped exponential backoff + jitter. Parallel branches run concurrently; joins wait for their inputs.</p>
        </section>

        <section id="triggers" className="manual-section">
          <h2>04 · Triggers &amp; webhooks</h2>
          <p><strong>Manual:</strong> Run button in the editor, with optional JSON input that becomes run variables. <strong>Webhook:</strong> each published workflow has a secret token URL — <code>POST /api/webhooks/{"{token}"}</code> with a JSON body starts a run from any external system (rate-limited to 60/min). Treat the token like a password; anyone holding it can start that workflow.</p>
        </section>

        <section id="runs" className="manual-section">
          <h2>05 · Runs &amp; outbox</h2>
          <p>Dashboard lists recent runs; open one for per-step status, attempts, outputs, logs and errors, plus <strong>Cancel</strong> (even mid-delay) and <strong>Retry</strong> for failed runs. Statuses: PENDING, RUNNING, WAITING (delay/retry), SUCCEEDED, FAILED, CANCELLED, SKIPPED (untaken branch). The <strong>outbox</strong> shows every queued email with recipient, subject and QUEUED status — durable proof the email step ran exactly once.</p>
        </section>

        <section id="durability" className="manual-section">
          <h2>06 · Durability, honestly</h2>
          <ul className="manual-list">
            <li>Every step execution is persisted before/after it runs; on restart, stale RUNNING steps are recovered and waiting delays resume from their stored wake time.</li>
            <li>Execution is <strong>at-least-once with idempotent effects</strong> (unique keys per run/step for email + recorded HTTP calls). True exactly-once to external systems is impossible — FlowForge does not pretend otherwise.</li>
            <li>Free-tier reality: backend sleeps after ~15 min idle (~1 min cold start), so delay timers can fire late. Database scales to zero when idle. This is a demo/portfolio deployment, not an SLA.</li>
            <li>Limits are enforced everywhere: rate limits (auth 10/min, webhook 60/min, run-start 30/min, API 300/min), 100 nodes / 200 edges per workflow, 30s step timeout, max 5 concurrent runs per user, SSRF-blocked HTTP targets.</li>
          </ul>
        </section>

        <section id="api" className="manual-section">
          <h2>07 · API overview</h2>
          <p className="muted">Base: <code>https://flowforge-backend-pt85.onrender.com</code> · JWT Bearer auth for everything except register/login/webhook/health.</p>
          <div className="manual-card manual-api">
            {API.map(([route, desc]) => (
              <div className="manual-api-row" key={route}><code>{route}</code><span>{desc}</span></div>
            ))}
          </div>
        </section>

        <section id="faq" className="manual-section">
          <h2>08 · FAQ &amp; troubleshooting</h2>
          {FAQ.map(([q, a]) => (
            <details className="manual-faq" key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
          <p className="manual-note">Still stuck? Read the <a href="https://github.com/Arifcodes11/flowforge-workflow-engine#readme" target="_blank" rel="noreferrer">README on GitHub</a> — architecture, limits table, local run instructions and roadmap live there.</p>
        </section>
      </div>
    </div>
  );
}
