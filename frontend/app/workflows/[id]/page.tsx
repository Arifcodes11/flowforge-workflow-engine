"use client";

import "@xyflow/react/dist/style.css";
import {
  Background, Controls, MiniMap, ReactFlow,
  addEdge, applyEdgeChanges, applyNodeChanges,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange,
} from "@xyflow/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FlowNode, { type FlowNodeData } from "@/components/editor/FlowNode";
import {
  API_URL, NODE_META, api, getToken, parseDefinition,
  type NodeType, type Workflow, type WorkflowDefinition, type WorkflowRun,
} from "@/lib/api";

const nodeTypes = { flowNode: FlowNode };
const PALETTE: NodeType[] = ["trigger", "http", "delay", "condition", "setVariable", "log", "email", "summarize"];

type RFNode = Node<FlowNodeData>;

function toRF(def: WorkflowDefinition): { nodes: RFNode[]; edges: Edge[] } {
  return {
    nodes: def.nodes.map((n) => ({
      id: n.id,
      type: "flowNode",
      position: n.position ?? { x: 100, y: 100 },
      data: { label: n.name, nodeType: n.type, config: n.config ?? {} },
    })),
    edges: def.edges.map((e) => ({
      id: e.id, source: e.source, target: e.target,
      sourceHandle: e.sourceHandle, label: e.label ?? e.sourceHandle,
      animated: true,
    })),
  };
}

function fromRF(nodes: RFNode[], edges: Edge[]): WorkflowDefinition {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.data.nodeType as NodeType,
      name: n.data.label,
      position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      config: (n.data.config as Record<string, unknown>) ?? {},
    })),
    edges: edges.map((e) => ({
      id: e.id, source: e.source, target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      label: typeof e.label === "string" ? e.label : e.sourceHandle ?? undefined,
    })),
  };
}

export default function EditorPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [name, setName] = useState("");
  const [nodes, setNodes] = useState<RFNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [configText, setConfigText] = useState("");
  const [runInput, setRunInput] = useState('{\n  "amount": 250\n}');
  const [versions, setVersions] = useState<{ version: number; createdAt: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadedRef = useRef(false);
  const counterRef = useRef(1);

  const selected = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId]);

  useEffect(() => {
    if (!getToken()) { router.push("/login"); return; }
    (async () => {
      try {
        const wf = await api<Workflow>(`/api/workflows/${id}`);
        setWorkflow(wf);
        setName(wf.name);
        const rf = toRF(parseDefinition(wf.draftDefinition));
        setNodes(rf.nodes);
        setEdges(rf.edges);
        setVersions(await api(`/api/workflows/${id}/versions?limit=20`));
        loadedRef.current = true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load workflow");
      }
    })();
  }, [id, router]);

  useEffect(() => {
    if (selected) setConfigText(JSON.stringify(selected.data.config ?? {}, null, 2));
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async (silent = false) => {
    if (!workflow) return;
    try {
      const wf = await api<Workflow>(`/api/workflows/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name, description: workflow.description ?? "",
          definition: JSON.stringify(fromRF(nodes, edges)),
        }),
      });
      setWorkflow(wf);
      if (!silent) setNotice("Draft saved.");
      setError(null);
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : "Save failed");
    }
  }, [workflow, id, name, nodes, edges]);

  // Debounced autosave: edits are saved 1.5s after you stop changing things,
  // never on every keystroke/drag frame (keeps request volume bounded).
  useEffect(() => {
    if (!loadedRef.current) return;
    const timer = setTimeout(() => { save(true); }, 1500);
    return () => clearTimeout(timer);
  }, [nodes, edges, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const onNodesChange = useCallback((changes: NodeChange<RFNode>[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);
  const onConnect = useCallback((connection: Connection) => {
    setEdges((eds) => addEdge({
      ...connection,
      id: `e-${Date.now()}`,
      label: connection.sourceHandle ?? undefined,
      animated: true,
    }, eds));
  }, []);

  function addNode(type: NodeType) {
    const nodeId = `${type}-${Date.now()}-${counterRef.current++}`;
    const offset = (nodes.length % 5) * 40;
    setNodes((nds) => [...nds, {
      id: nodeId,
      type: "flowNode",
      position: { x: 140 + offset, y: 120 + offset },
      data: {
        label: NODE_META[type].label,
        nodeType: type,
        config: { ...NODE_META[type].defaultConfig },
      },
    }]);
    setSelectedId(nodeId);
  }

  function applyConfig() {
    if (!selected) return;
    try {
      const config = JSON.parse(configText);
      setNodes((nds) => nds.map((n) => n.id === selected.id
        ? { ...n, data: { ...n.data, config } } : n));
      setNotice("Node config updated (autosaves).");
      setError(null);
    } catch {
      setError("Config is not valid JSON.");
    }
  }

  function deleteSelected() {
    if (!selected) return;
    setNodes((nds) => nds.filter((n) => n.id !== selected.id));
    setEdges((eds) => eds.filter((e) => e.source !== selected.id && e.target !== selected.id));
    setSelectedId(null);
  }

  async function publish() {
    setBusy(true);
    try {
      await save(true);
      const wf = await api<Workflow>(`/api/workflows/${id}/publish`, { method: "POST" });
      setWorkflow(wf);
      setVersions(await api(`/api/workflows/${id}/versions?limit=20`));
      setNotice(`Published version ${wf.version}. Webhook trigger is now live.`);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
    } finally { setBusy(false); }
  }

  async function rollback(version: number) {
    if (!window.confirm(`Roll back to version ${version}?`)) return;
    try {
      const wf = await api<Workflow>(`/api/workflows/${id}/rollback/${version}`, { method: "POST" });
      setWorkflow(wf);
      const rf = toRF(parseDefinition(wf.draftDefinition));
      setNodes(rf.nodes);
      setEdges(rf.edges);
      setNotice(`Rolled back to version ${version}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rollback failed");
    }
  }

  async function run() {
    setBusy(true);
    try {
      await save(true);
      let input: Record<string, unknown> = {};
      try { input = JSON.parse(runInput || "{}"); }
      catch { setError("Run input is not valid JSON."); setBusy(false); return; }
      const runRes = await api<WorkflowRun>(`/api/workflows/${id}/run`, {
        method: "POST",
        body: JSON.stringify({ input }),
      });
      router.push(`/runs/${runRes.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run failed to start");
      setBusy(false);
    }
  }

  if (!workflow && !error) {
    return <div className="container" style={{ padding: "3rem 1.25rem" }}>Loading editor...</div>;
  }

  return (
    <div className="editor-shell">
      <div className="editor-toolbar">
        <Link href="/dashboard" className="btn btn-ghost btn-sm">← Dashboard</Link>
        <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-label="Workflow name" />
        <span className="badge">{workflow && workflow.version > 0 ? `published v${workflow.version}` : "draft"}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => save()}>Save draft</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={publish}>Publish</button>
        <button className="btn btn-sm" disabled={busy} onClick={run}>▶ Run</button>
      </div>
      {(error || notice) && (
        <div style={{ padding: "0 1rem" }}>
          {error && <div className="error-box">{error}</div>}
          {notice && <div className="notice-box">{notice}</div>}
        </div>
      )}
      <div className="editor-main">
        <aside className="palette" aria-label="Node palette">
          <div className="eyebrow" style={{ marginBottom: "0.7rem" }}>add node</div>
          {PALETTE.map((type) => (
            <button key={type} onClick={() => addNode(type)}>
              + {NODE_META[type].label}
              <span className="hint">{NODE_META[type].hint}</span>
            </button>
          ))}
          <p className="muted" style={{ fontSize: "0.78rem" }}>
            Drag from a node's right handle to another node's left handle to connect.
            Condition nodes have true (top) and false (bottom) handles.
            Select + Delete removes nodes/edges. Drafts autosave.
          </p>
        </aside>

        <div className="canvas-wrap">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            onPaneClick={() => setSelectedId(null)}
            fitView
            colorMode="dark"
          >
            <Background color="#2a2a2a" gap={22} />
            <Controls />
            <MiniMap pannable zoomable style={{ background: "#111" }} />
          </ReactFlow>
        </div>

        <aside className="config-panel" aria-label="Node configuration">
          {selected ? (
            <>
              <div className="eyebrow">node · {selected.data.nodeType}</div>
              <label htmlFor="node-name">Name</label>
              <input id="node-name" value={selected.data.label} maxLength={120}
                     onChange={(e) => setNodes((nds) => nds.map((n) => n.id === selected.id
                       ? { ...n, data: { ...n.data, label: e.target.value } } : n))} />
              <label htmlFor="node-config">Config (JSON)</label>
              <textarea id="node-config" value={configText} onChange={(e) => setConfigText(e.target.value)} />
              <p className="muted" style={{ fontSize: "0.8rem" }}>
                Use <code>{"{{variable}}"}</code> templates. Common keys: url/method (http),
                seconds (delay), variable/operator/value (condition), to/subject/body (email),
                maxAttempts + retryBackoffMs (retries, capped by server limits).
              </p>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <button className="btn btn-sm" onClick={applyConfig}>Apply config</button>
                <button className="btn btn-danger btn-sm" onClick={deleteSelected}>Delete node</button>
              </div>
            </>
          ) : (
            <>
              <div className="eyebrow">workflow</div>
              <label htmlFor="run-input">Run input (JSON variables)</label>
              <textarea id="run-input" value={runInput} onChange={(e) => setRunInput(e.target.value)}
                        style={{ minHeight: 90 }} />
              <button className="btn btn-sm" disabled={busy} onClick={run} style={{ marginTop: "0.7rem" }}>
                ▶ Run with this input
              </button>
              <label>Webhook trigger URL (after publish)</label>
              <pre className="code-block" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                {workflow ? `POST ${API_URL}/api/webhooks/${workflow.webhookToken}` : ""}
              </pre>
              <p className="muted" style={{ fontSize: "0.8rem" }}>
                Send a JSON body; its fields become workflow variables. The token is the
                credential - treat it like a password.
              </p>
              <label>Published versions</label>
              {versions.length === 0 ? (
                <p className="muted" style={{ fontSize: "0.85rem" }}>Not published yet.</p>
              ) : versions.map((v) => (
                <div key={v.version} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.35rem 0", borderBottom: "1px solid var(--border)" }}>
                  <span className="mono" style={{ fontSize: "0.85rem" }}>
                    v{v.version} · {new Date(v.createdAt).toLocaleString()}
                  </span>
                  <button className="btn btn-ghost btn-sm" onClick={() => rollback(v.version)}>Rollback</button>
                </div>
              ))}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
