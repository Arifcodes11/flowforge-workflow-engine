"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";

export interface FlowNodeData {
  label: string;
  nodeType: string;
  status?: string;
  [key: string]: unknown;
}

/** Custom React Flow node. Condition nodes expose true/false source handles. */
export default function FlowNode({ data, selected }: NodeProps) {
  const d = data as FlowNodeData;
  const isCondition = d.nodeType === "condition";
  return (
    <div className={`ff-node${selected ? " selected" : ""}${d.status ? ` status-${d.status}` : ""}`}>
      {d.nodeType !== "trigger" && <Handle type="target" position={Position.Left} />}
      <div className="node-type">{d.nodeType}{d.status ? ` · ${d.status}` : ""}</div>
      <div className="node-name">{d.label}</div>
      {isCondition ? (
        <>
          <Handle type="source" position={Position.Right} id="true" style={{ top: "30%" }} />
          <Handle type="source" position={Position.Right} id="false" style={{ top: "72%" }} />
          <div className="branch-label" style={{ textAlign: "right" }}>true ↑ · false ↓</div>
        </>
      ) : (
        <Handle type="source" position={Position.Right} />
      )}
    </div>
  );
}
