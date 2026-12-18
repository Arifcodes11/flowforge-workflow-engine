export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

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

/**
 * Token storage tradeoff (portfolio MVP): the JWT lives in localStorage, which is
 * simple but readable by any XSS. For production, move to an httpOnly cookie set
 * by the backend plus CSRF protection. Documented in the README.
 */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("flowforge-token");
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem("flowforge-token", token);
  else window.localStorage.removeItem("flowforge-token");
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      `Cannot reach the FlowForge backend at ${API_URL}. Is Spring Boot running? (cd backend && ./mvnw spring-boot:run)`,
      0,
    );
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) setToken(null);
    throw new ApiError(data.error ?? `Request failed (${response.status})`, response.status);
  }
  return data as T;
}

export function parseDefinition(json: string | null): WorkflowDefinition {
  if (!json) return { nodes: [], edges: [] };
  try {
    const def = JSON.parse(json);
    return { nodes: def.nodes ?? [], edges: def.edges ?? [] };
  } catch {
    return { nodes: [], edges: [] };
  }
}

export const NODE_META: Record<NodeType, { label: string; hint: string; defaultConfig: Record<string, unknown> }> = {
  trigger: { label: "Trigger", hint: "Manual / webhook start", defaultConfig: { triggerType: "manual" } },
  http: { label: "HTTP request", hint: "Call any API", defaultConfig: { method: "GET", url: "https://jsonplaceholder.typicode.com/todos/1", outputVariable: "httpResponse", statusVariable: "httpStatus", maxAttempts: 3, retryBackoffMs: 1000 } },
  delay: { label: "Delay / wait", hint: "Durable timer", defaultConfig: { seconds: 5 } },
  condition: { label: "Condition if/else", hint: "Branch on a variable", defaultConfig: { variable: "amount", operator: ">", value: 100 } },
  setVariable: { label: "Set variable", hint: "Transform data", defaultConfig: { variable: "amount", value: 250 } },
  log: { label: "Log", hint: "Write to run log", defaultConfig: { message: "Hello {{amount}}" } },
  email: { label: "Send email", hint: "Persisted outbox", defaultConfig: { to: "you@example.com", subject: "FlowForge alert", body: "Amount was {{amount}}", maxAttempts: 3 } },
  summarize: { label: "AI summarize", hint: "Local extractive (not an LLM)", defaultConfig: { inputVariable: "article", outputVariable: "summary", maxSentences: 2 } },
};

export function demoDefinition(): WorkflowDefinition {
  return {
    nodes: [
      { id: "trigger-1", type: "trigger", name: "Webhook / manual trigger", position: { x: 40, y: 220 }, config: { triggerType: "webhook" } },
      { id: "http-1", type: "http", name: "Call public API", position: { x: 300, y: 220 }, config: { method: "GET", url: "https://jsonplaceholder.typicode.com/todos/1", outputVariable: "healthResponse", statusVariable: "httpStatus", maxAttempts: 3, retryBackoffMs: 500 } },
      { id: "cond-1", type: "condition", name: "API returned 200?", position: { x: 580, y: 220 }, config: { variable: "httpStatus", operator: "==", value: 200 } },
      { id: "email-1", type: "email", name: "Email: all good", position: { x: 860, y: 110 }, config: { to: "you@example.com", subject: "FlowForge demo: API call succeeded", body: "API returned {{httpStatus}}. Amount: {{amount}}", maxAttempts: 3 } },
      { id: "log-1", type: "log", name: "Log: problem", position: { x: 860, y: 330 }, config: { message: "API call failed with status {{httpStatus}}" } },
      { id: "delay-1", type: "delay", name: "Wait 5 seconds", position: { x: 300, y: 440 }, config: { seconds: 5 } },
      { id: "log-2", type: "log", name: "Log after delay", position: { x: 580, y: 440 }, config: { message: "Delay finished - this step survived in the database, not in memory." } },
    ],
    edges: [
      { id: "e1", source: "trigger-1", target: "http-1" },
      { id: "e2", source: "http-1", target: "cond-1" },
      { id: "e3", source: "cond-1", target: "email-1", sourceHandle: "true", label: "true" },
      { id: "e4", source: "cond-1", target: "log-1", sourceHandle: "false", label: "false" },
      { id: "e5", source: "trigger-1", target: "delay-1" },
      { id: "e6", source: "delay-1", target: "log-2" },
    ],
  };
}
