import Link from "next/link";
import { Hero3D, PhysicsStrip } from "@/components/landing/LandingVisuals";

const FEATURES = [
  {
    title: "Durable execution",
    body: "Every step is persisted before and after it runs. Kill the server mid-workflow and it resumes from the last completed step - not from scratch. Delays live in the database as wake-up times, so a 'wait 2 days' node survives restarts.",
  },
  {
    title: "Retries + idempotent effects",
    body: "Failed steps retry with exponential backoff. Execution is at-least-once, but each step carries an idempotency key, so a re-run never sends the same email or repeats the same HTTP call twice.",
  },
  {
    title: "Visual DAG builder",
    body: "Drag nodes, connect edges, branch with if/else true/false handles, publish versioned snapshots and roll back. Then watch the run light up node by node with per-step logs and outputs.",
  },
  {
    title: "Real node types",
    body: "Webhook and manual triggers, real HTTP calls, durable delay, condition, set-variable transforms, email via a persisted outbox, and a local extractive summarizer (clearly labelled - not a fake LLM).",
  },
  {
    title: "Java 21 engine",
    body: "Spring Boot 3 on virtual threads. Ready branches execute in parallel, cycles are rejected by DAG validation, and a scheduler poller resumes due timers and retries from Postgres or zero-setup H2.",
  },
  {
    title: "Honest MVP scope",
    body: "No fake Kafka, Kubernetes or multi-tenancy claims. The README lists exactly what is built, what is roadmap, and how the design scales to fair scheduling, quotas and a plugin SDK.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <Hero3D />
        <div className="container hero-content">
          <div className="eyebrow">$ flowforge --durable --visual</div>
          <h1>Workflows that survive crashes.</h1>
          <p>
            FlowForge is a mini Zapier / n8n with a Temporal-style heart: design automations
            visually, and the Java engine runs them reliably - with retries, durable delays,
            branching and idempotent side effects.
          </p>
          <div className="hero-actions">
            <Link href="/register" className="btn">Build a workflow</Link>
            <Link href="/dashboard" className="btn btn-ghost">Open dashboard</Link>
          </div>
          <p className="mono muted" style={{ marginTop: "1.2rem", fontSize: "0.85rem" }}>
            webhook → http → wait 2d → if/else → email → summarize
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>Grab the nodes. Throw them around.</h2>
          <p className="muted" style={{ maxWidth: 640 }}>
            These are the building blocks of every FlowForge workflow, simulated with Matter.js
            physics. In the editor they connect into a DAG instead of a pile.
          </p>
          <PhysicsStrip />
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <h2>Why it stands out</h2>
          <p className="muted">Not another CRUD or ticketing clone - an execution engine.</p>
          <div className="grid grid-3" style={{ marginTop: "1.5rem" }}>
            {FEATURES.map((f) => (
              <article className="card" key={f.title}>
                <h3 style={{ marginTop: 0 }}>{f.title}</h3>
                <p className="muted" style={{ marginBottom: 0 }}>{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
