// Shared API/domain types for the FlowForge frontend.
// Kept separate from the HTTP client (lib/api.ts) and demo data (lib/demo.ts).

export type NodeType =
  | "trigger" | "http" | "delay" | "condition"
  | "setVariable" | "log" | "email" | "summarize";

export interface WorkflowNodeDef {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}

export interface WorkflowEdgeDef {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  label?: string;
}

export interface WorkflowDefinition {
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
}

export interface Workflow {
  id: number;
  name: string;
  description: string | null;
  draftDefinition: string;
  publishedDefinition: string | null;
  version: number;
  webhookToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface StepExecution {
  id: number;
  nodeId: string;
  nodeType: string;
  nodeName: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  wakeAt: string | null;
  nextAttemptAt: string | null;
  output: Record<string, unknown>;
  log: string | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface WorkflowRun {
  id: number;
  workflowId: number;
  status: string;
  triggerType: string;
  context: Record<string, unknown>;
  input: Record<string, unknown>;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  steps: StepExecution[];
  definition: string;
}

export interface OutboxEmail {
  id: number;
  runId: number;
  to: string;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  userId: number;
  email: string;
  name: string;
}
