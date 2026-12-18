// Node palette metadata and the one-click demo workflow definition.

import type { NodeType, WorkflowDefinition } from "./types";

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
