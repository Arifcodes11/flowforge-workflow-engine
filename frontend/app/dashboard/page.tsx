"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  api, demoDefinition, getToken,
  type OutboxEmail, type Workflow, type WorkflowRun,
} from "@/lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [outbox, setOutbox] = useState<OutboxEmail[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");

  const load = useCallback(async () => {
    try {
      const [wf, rn, ob] = await Promise.all([
        api<Workflow[]>("/api/workflows?limit=50"),
        api<WorkflowRun[]>("/api/runs?limit=20"),
        api<OutboxEmail[]>("/api/outbox?limit=20"),
      ]);
      setWorkflows(wf);
      setRuns(rn);
      setOutbox(ob);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.push("/login");
      return;
    }
    load();
  }, [load, router]);

  async function createWorkflow(name: string, definition?: string) {
    setBusy(true);
    try {
      const wf = await api<Workflow>("/api/workflows", {
        method: "POST",
        body: JSON.stringify({ name, description: "", definition: definition ?? null }),
      });
      router.push(`/workflows/${wf.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create workflow");
      setBusy(false);
    }
  }

  async function loadDemo() {
    setBusy(true);
    try {
      const wf = await api<Workflow>("/api/workflows", {
        method: "POST",
        body: JSON.stringify({
          name: "Demo: API check + delay + email",
          description: "webhook -> HTTP -> condition -> email/log, plus a parallel 5s durable delay",
          definition: JSON.stringify(demoDefinition()),
        }),
      });
      await api(`/api/workflows/${wf.id}/publish`, { method: "POST" });
      router.push(`/workflows/${wf.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load demo");
      setBusy(false);
    }
  }

  async function deleteWorkflow(id: number) {
    if (!window.confirm("Delete this workflow?")) return;
    try {
      await api(`/api/workflows/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="container" style={{ paddingTop: "2rem", paddingBottom: "3rem" }}>
      <div className="eyebrow">$ flowforge dashboard</div>
      <h1 style={{ margin: "0.3rem 0 1rem" }}>Your workflows</h1>
      {error && <div className="error-box">{error}</div>}

      <div className="card" style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <input
            placeholder="New workflow name..."
            value={newName}
            maxLength={120}
            onChange={(e) => setNewName(e.target.value)}
            style={{ flex: "1 1 220px", width: "auto" }}
          />
          <button className="btn" disabled={busy || !newName.trim()}
                  onClick={() => createWorkflow(newName.trim())}>
            + Create workflow
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={loadDemo}>
            Load demo workflow
          </button>
        </div>
        <p className="muted" style={{ marginBottom: 0, fontSize: "0.9rem" }}>
          New here? Load the demo, press <strong>Run</strong>, and watch the nodes light up.
          It calls a public API, branches on the status, queues an email in the outbox,
          and runs a parallel 5-second durable delay. <Link href="/manual">Read the user manual</Link>.
        </p>
      </div>

      {workflows.length === 0 ? (
        <div className="notice-box">No workflows yet. Create one above or load the demo.</div>
      ) : (
        <div className="grid grid-2">
          {workflows.map((wf) => (
            <article className="card" key={wf.id}>
              <h3 style={{ margin: "0 0 0.3rem" }}>{wf.name}</h3>
              <p className="muted" style={{ margin: "0 0 0.8rem", fontSize: "0.92rem" }}>
                {wf.description || "No description"}<br />
                <span className="mono">
                  {wf.version > 0 ? `published v${wf.version}` : "draft only - not published"}
                </span>
              </p>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <Link href={`/workflows/${wf.id}`} className="btn btn-sm">Open editor</Link>
                <button className="btn btn-danger btn-sm" onClick={() => deleteWorkflow(wf.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 style={{ marginTop: "2.5rem" }}>Recent runs</h2>
      {runs.length === 0 ? (
        <p className="muted">No runs yet.</p>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table className="table">
            <thead><tr><th>Run</th><th>Status</th><th>Trigger</th><th>Started</th><th></th></tr></thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td className="mono">#{run.id}</td>
                  <td><span className={`badge badge-${run.status}`}>{run.status}</span></td>
                  <td>{run.triggerType}</td>
                  <td className="muted">{new Date(run.createdAt).toLocaleString()}</td>
                  <td><Link href={`/runs/${run.id}`}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: "2.5rem" }}>Email outbox</h2>
      <p className="muted" style={{ fontSize: "0.92rem" }}>
        Emails queued by email nodes. FlowForge stores them durably; wiring a real SMTP
        sender to deliver QUEUED rows is documented in the README.
      </p>
      {outbox.length === 0 ? (
        <p className="muted">Outbox is empty.</p>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table className="table">
            <thead><tr><th>To</th><th>Subject</th><th>Status</th><th>Queued</th></tr></thead>
            <tbody>
              {outbox.map((mail) => (
                <tr key={mail.id}>
                  <td>{mail.to}</td>
                  <td>{mail.subject}</td>
                  <td><span className="badge">{mail.status}</span></td>
                  <td className="muted">{new Date(mail.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
