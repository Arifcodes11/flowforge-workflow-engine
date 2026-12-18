package com.flowforge.engine;

import com.flowforge.config.LimitsProperties;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.*;

/**
 * Workflow definition JSON shared with the frontend:
 * { "nodes": [{id,type,name,position:{x,y},config:{...}}],
 *   "edges": [{id,source,target,sourceHandle?:"true"|"false",label?}] }
 */
public record Definition(List<NodeDef> nodes, List<EdgeDef> edges) {

    public record NodeDef(String id, String type, String name,
                          Map<String, Object> position, Map<String, Object> config) {
        public Map<String, Object> configOrEmpty() {
            return config == null ? Map.of() : config;
        }
        public String displayName() {
            return name == null || name.isBlank() ? type : name;
        }
    }

    public record EdgeDef(String id, String source, String target, String sourceHandle, String label) {
        public String branch() {
            if (sourceHandle != null && !sourceHandle.isBlank()) return sourceHandle;
            return label;
        }
    }

    public static final Set<String> NODE_TYPES = Set.of(
            "trigger", "http", "delay", "condition", "setVariable", "log", "email", "summarize");

    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static Definition parse(String json) {
        try {
            Definition def = MAPPER.readValue(json, Definition.class);
            if (def.nodes() == null || def.edges() == null) {
                throw new IllegalArgumentException("Definition must contain nodes and edges arrays");
            }
            return def;
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid workflow definition JSON: " + e.getMessage());
        }
    }

    public Map<String, NodeDef> nodeMap() {
        Map<String, NodeDef> map = new LinkedHashMap<>();
        for (NodeDef n : nodes) map.put(n.id(), n);
        return map;
    }

    public List<EdgeDef> incoming(String nodeId) {
        return edges.stream().filter(e -> e.target().equals(nodeId)).toList();
    }

    public void validate() { validate(new LimitsProperties()); }

    /** Throws IllegalArgumentException with a human-readable message if invalid or over a limit. */
    public void validate(LimitsProperties limits) {
        if (nodes.size() > limits.getMaxNodesPerWorkflow())
            throw new IllegalArgumentException("Too many nodes: " + nodes.size() + " (max " + limits.getMaxNodesPerWorkflow() + ")");
        if (edges.size() > limits.getMaxEdgesPerWorkflow())
            throw new IllegalArgumentException("Too many edges: " + edges.size() + " (max " + limits.getMaxEdgesPerWorkflow() + ")");
        if (nodes.isEmpty()) throw new IllegalArgumentException("Workflow has no nodes");
        Set<String> ids = new HashSet<>();
        boolean hasTrigger = false;
        for (NodeDef n : nodes) {
            if (n.id() == null || n.id().isBlank()) throw new IllegalArgumentException("Every node needs an id");
            if (!ids.add(n.id())) throw new IllegalArgumentException("Duplicate node id: " + n.id());
            if (n.type() == null || !NODE_TYPES.contains(n.type()))
                throw new IllegalArgumentException("Unknown node type: " + n.type());
            if (n.type().equals("trigger")) hasTrigger = true;
            if (n.name() != null && n.name().length() > 120)
                throw new IllegalArgumentException("Node name too long (max 120 chars)");
            for (Object v : n.configOrEmpty().values()) {
                if (v instanceof String str && str.length() > 10_000)
                    throw new IllegalArgumentException("Node config value too long (max 10000 chars)");
            }
            if (n.type().equals("delay")) {
                long seconds = NodeExecutor.intCfg(n.configOrEmpty(), "seconds", 5);
                if (seconds < limits.getDelayMinSeconds() || seconds > limits.getDelayMaxSeconds())
                    throw new IllegalArgumentException("Delay seconds must be between "
                            + limits.getDelayMinSeconds() + " and " + limits.getDelayMaxSeconds());
            }
            int maxAttempts = NodeExecutor.intCfg(n.configOrEmpty(), "maxAttempts", 1);
            if (maxAttempts < 1 || maxAttempts > limits.getMaxRetriesCap())
                throw new IllegalArgumentException("maxAttempts must be between 1 and " + limits.getMaxRetriesCap());
        }
        if (!hasTrigger) throw new IllegalArgumentException("Workflow needs a trigger node");
        for (EdgeDef e : edges) {
            if (!ids.contains(e.source())) throw new IllegalArgumentException("Edge from unknown node: " + e.source());
            if (!ids.contains(e.target())) throw new IllegalArgumentException("Edge to unknown node: " + e.target());
            if (e.source().equals(e.target())) throw new IllegalArgumentException("Self-loop on node: " + e.source());
        }
        // Cycle detection via Kahn's algorithm (topological sort).
        Map<String, Integer> indegree = new HashMap<>();
        Map<String, List<String>> adj = new HashMap<>();
        ids.forEach(id -> { indegree.put(id, 0); adj.put(id, new ArrayList<>()); });
        for (EdgeDef e : edges) {
            adj.get(e.source()).add(e.target());
            indegree.merge(e.target(), 1, Integer::sum);
        }
        Deque<String> queue = new ArrayDeque<>();
        indegree.forEach((id, d) -> { if (d == 0) queue.add(id); });
        int visited = 0;
        while (!queue.isEmpty()) {
            String cur = queue.poll();
            visited++;
            for (String next : adj.get(cur)) {
                if (indegree.merge(next, -1, Integer::sum) == 0) queue.add(next);
            }
        }
        if (visited != ids.size())
            throw new IllegalArgumentException("Workflow contains a cycle - workflows must be DAGs");
    }
}
