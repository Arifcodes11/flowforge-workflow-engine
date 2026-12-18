"use client";

import "@xyflow/react/dist/style.css";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import FlowNode, { type FlowNodeData } from "@/components/editor/FlowNode";
import { api, getToken, parseDefinition, type WorkflowRun } from "@/lib/api";

const nodeTypes = { flowNode: FlowNode };
const TERMINAL = ["SUCCEEDED", "FAILED", "CANCELLED"];
// Polling limits: fixed interval, stops on terminal state, and hard-stops
// after 10 minutes so a forgotten tab never polls forever.
const POLL_INTERVAL_MS = 1500;
const MAX_POLL_MS = 10 * 60 * 1000;

export default function RunPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [run, setRun] = useState<WorkflowRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollingStopped, setPollingStopped] = useState(false);
  const startedPollingRef = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const data = await api<WorkflowRun>(`/api/runs/${id}`);
      setRun(data);
      setError(null);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load run");
      return null;
    }
  }, [id]);

  useEffect(() => {
    if (!getToken()) { router.push("/login"); return; }
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    startedPollingRef.current = Date.now();

    const tick = async () => {
      const data = await load();
      if (cancelled) return;
      if (data && TERMINAL.includes(data.status)) return; // stop on completion/failure
      if (Date.now() - startedPollingRef.current > MAX_POLL_MS) {
        setPollingStopped(true); // hard cap - no infinite polling
        return;
      }
      timer = setTimeout(tick, POLL_INTERVAL_MS);
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [load, router]);

  async function act(action: "cancel" | "retry") {
    try {
      const data = await api<WorkflowRun>(`/api/runs/${id}/${action}`, { method: "POST" });
      setRun(data);
      if (action === "retry") {
        // Resume polling for the retried run (same caps apply).
        startedPollingRef.current = Date.now();
        setPollingStopped(false);
        const poll = async () => {
          const fresh = await load();
          if (fresh && !TERMINAL.includes(fresh.status)
              && Date.now() - startedPollingRef.current <= MAX_POLL_MS) {
            setTimeout(poll, POLL_INTERVAL_MS);
          }
        };
        setTimeout(poll, POLL_INTERVAL_MS);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `${action} failed`);
    }
  }

  if (!run) {
    return (
      <div className="container" style={{ padding: "3rem 1.25rem" }}>
        {error ? <div className="error-box">{error}</div> : "Loading run..."}
      </div>
    );
  }

  const def = parseDefinition(run.definition);
  const stepByNode = new Map(run.steps.map((s) => [s.nodeId, s]));
  const nodes: Node<FlowNodeData>[] = def.nodes.map((n) => ({
    id: n.id,
    type: "flowNode",
    position: n.position ?? { x: 100, y: 100 },
    data: { label: n.name, nodeType: n.type, status: stepByNode.get(n.id)?.status ?? "PENDING" },
  }));
  const edges: Edge[] = def.edges.map((e) => ({
    id: e.id, source: e.source, target: e.target,
    sourceHandle: e.sourceHandle, label: e.label ?? e.sourceHandle, animated: true,
  }));

  return (
    <div className="container" style={{ paddingTop: "2rem", paddingBottom: "3rem" }}>
      <div className="eyebrow">$ flowforge run #{run.id}</div>
      <div style={{ display: "flex", gap: "0.7rem", alignItems: "center", flexWrap: "wrap", margin: "0.4rem 0 1rem" }}>
        <h1 style={{ margin: 0 }}>Run #{run.id}</h1>
        <span className={`badge badge-${run.status}`}>{run.status}</span>
        <span className="muted mono" style={{ fontSize: "0.85rem" }}>
          trigger: {run.triggerType} · {new Date(run.createdAt).toLocaleString()}
        </span>
        <span style={{ flex: 1 }} />
        <Link href={`/workflows/${run.workflowId}`} className="btn btn-ghost btn-sm">Open workflow</Link>
        {!TERMINAL.includes(run.status) && (
          <button className="btn btn-danger btn-sm" onClick={() => act("cancel")}>Cancel run</button>
        )}
        {(run.status === "FAILED" || run.status === "CANCELLED") && (
          <button className="btn btn-sm" onClick={() => act("retry")}>Retry failed steps</button>
        )}
      </div>

      {error && <div className="error-box">{error}</div>}
      {run.error && <div className="error-box">{run.error}</div>}
      {pollingStopped && !TERMINAL.includes(run.status) && (
        <div className="notice-box">
          Live polling stopped after 10 minutes (polling limit).{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>Refresh</button>
        </div>
      )}
      {!TERMINAL.includes(run.status) && !pollingStopped && (
        <p className="muted mono" style={{ fontSize: "0.85rem" }}>
          ● live - polling every {POLL_INTERVAL_MS / 1000}s, stops automatically when the run finishes
        </p>
      )}

      <div className="card" style={{ height: 420, padding: 0, overflow: "hidden", marginBottom: "1.5rem" }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes}
                   nodesDraggable={false} nodesConnectable={false} fitView colorMode="dark">
          <Background color="#2a2a2a" gap={22} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <h2>Steps</h2>
      <div className="card" style={{ overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr><th>Node</th><th>Status</th><th>Attempts</th><th>Log / output</th></tr>
          </thead>
          <tbody>
            {run.steps.map((step) => (
              <tr key={step.id}>
                <td>
                  <strong>{step.nodeName}</strong>
                  <div className="muted mono" style={{ fontSize: "0.75rem" }}>{step.nodeType}</div>
                </td>
                <td>
                  <span className={`badge badge-${step.status}`}>{step.status}</span>
                  {step.status === "WAITING" && step.wakeAt && (
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      wakes {new Date(step.wakeAt).toLocaleTimeString()}
                    </div>
                  )}
                  {step.status === "RETRY_WAIT" && step.nextAttemptAt && (
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      retries {new Date(step.nextAttemptAt).toLocaleTimeString()}
                    </div>
                  )}
                </td>
                <td className="mono">{step.attempts}/{step.maxAttempts}</td>
                <td style={{ maxWidth: 460 }}>
                  {step.log && <div>{step.log}</div>}
                  {step.error && step.status === "FAILED" && (
                    <div style={{ color: "var(--bad)" }}>{step.error}</div>
                  )}
                  {Object.keys(step.output ?? {}).length > 0 && (
                    <pre className="code-block" style={{ marginTop: "0.4rem", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {JSON.stringify(step.output, null, 2)}
                    </pre>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ marginTop: "2rem" }}>Run context (variables)</h2>
      <pre className="code-block">{JSON.stringify(run.context, null, 2)}</pre>
    </div>
  );
}
