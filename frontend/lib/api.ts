// Typed HTTP client for the FlowForge backend.
// Types live in lib/types.ts; demo data in lib/demo.ts. Both are re-exported
// here so existing "@/lib/api" imports keep working.

import type { WorkflowDefinition } from "./types";

export type {
  AuthResponse,
  NodeType,
  OutboxEmail,
  StepExecution,
  Workflow,
  WorkflowDefinition,
  WorkflowEdgeDef,
  WorkflowNodeDef,
  WorkflowRun,
} from "./types";
export { NODE_META, demoDefinition } from "./demo";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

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
