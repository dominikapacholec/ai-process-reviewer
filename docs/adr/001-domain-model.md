# ADR-001: Process domain model

- **Status:** Accepted
- **Date:** 2026-11-25
- **Related:** ADR-002 Diagram library (planned, after a Workflow Builder SDK spike), ADR-003 Validation engine (planned)

## Context

The application consists of a diagram editor (library not yet chosen: Workflow Builder SDK or ng-diagram), a deterministic validator, and an optional AI review. The validator and the AI must work on a shared model that is independent of the diagram library.

Most of the time the editor holds an incomplete or invalid process: a decision with a single branch, a node without a name, a removed step. Users must be able to save such a process and keep editing it. Validation reports problems; it never blocks anything.

## Decision drivers

- Independence from the diagram library.
- Pure semantics for the validator and the AI, with no presentation data.
- Tolerance for invalid processes.
- Stable identifiers: renaming does not break connections, and the AI refers to elements by ID.
- Cheap, non-breaking extensions in the future.

## Decisions

### D1. Semantics separated from presentation

`Process` contains only the semantics of the process. `ProcessDocument` is what the application stores: a `Process` plus the layout the editor needs. The validator and the AI take a `Process`, so the compiler, not a convention, guarantees they do not depend on layout.

Layout is namespaced into nodes and edges. Consistency rules:
- a node with no layout entry gets an automatic position;
- orphaned entries are ignored and removed on save;
- layout is never a source of validation errors.

### D2. Two levels of validity

| | Level 1: document validity | Level 2: process validity |
|---|---|---|
| Question | Can a graph be built from this, and is it clear what every element is? | Is this a good process? |
| Tool | Zod schema, at the system boundary (file, API, storage) | Validation rules, after every change |
| On failure | The document is rejected with one readable message and a path to the error | A list of `ValidationIssue`s on specific elements; nothing is blocked |

**Criteria for assigning a check to a level:**

1. Can a user reach this state through normal editing? Yes → level 2.
2. Can the problem be pointed at a specific element? Yes → level 2.
3. Without it, would the system be unable to build the graph index or interpret an element? Yes → level 1.

**Identity vs reference:** an element's own `id` is its identity. It must be a non-empty string, unique within its collection (level 1). A reference (`source`, `target`) is a relation: any string, which may not point to any node (level 2).

**Examples:**

| Case | Level | Rationale |
|---|---|---|
| `nodes` is not an array | 1 | No graph can be built |
| Unsupported `schemaVersion` (e.g. a file from a newer app version) | 1 | It is unknown how to read the document |
| Unknown node `kind` | 1 | No rule knows what the element means |
| Unknown `condition.type` variant | 1 | Same as above |
| Empty process, node or edge `id` | 1 | No identity; the element cannot be pointed at |
| Duplicate `id` in `nodes` or in `edges` | 1 | The editor never produces duplicates; pointing by ID would be ambiguous; diagram libraries cannot render such a graph |
| `label: ""` | 2 | A normal state during editing |
| Process `name: ""` | 2 | A normal state during editing (e.g. while renaming); a rule reports it |
| `source`/`target` points to a missing node (including `""`) | 2 | The edge has its own ID, so the problem can be pointed at |
| No start node | 2 | The normal state of a new process |
| A decision with one branch or without conditions | 2 | A normal state during editing |
| A condition on an edge leaving a node other than `decision` | 2 | The edge can be pointed at |
| An edge with `source === target` (a "retry" loop) | not an error | A legitimate pattern. A loop with no exit is caught by the general "can reach an end" rule |

**Deliberately rejected alternative:** a separate `ValidProcess` type ("parse, don't validate"). The validator by definition works on invalid processes, and the AI review must also run on a process with errors (it receives them as context). Worth reconsidering once a feature requires a valid process, e.g. export to an execution engine.

### D3. Identifiers

- `NodeId` and `EdgeId` are branded strings (Zod `.brand()`), so mixing up a node ID and an edge ID is a compile error. `ProcessId` is a plain `string`.
- IDs are opaque, generated once when an element is created (`crypto.randomUUID()`), and never derived from labels.
- The editor and the domain use the same IDs, so the mapper does not translate identifiers. **Condition:** the spike confirms that the chosen library accepts externally assigned IDs and never rewrites them. *Confirmed by the Workflow Builder spike; see ADR-002 (D1, D6), which also refines how edge IDs drawn in the editor are generated.*

### D4. Nodes

- A flat `ProcessNode`, without a union type per `kind`. Changing a node's type (e.g. `task` → `decision`) is a single-field edit.
- `kind` ∈ {`start`, `end`, `task`, `decision`}. Parallel gateways are outside the MVP.
- `label` is a required field but may be empty.
- **No metadata in this version.** Neither the validator nor the editor uses it. Adding an optional field later is a non-breaking change (D7). We expect `owner?` to be added together with the AI review ADR; this is a deliberate deferral, not an oversight.

### D5. Edges and conditions

- A branch condition belongs to the edge, not to the decision node's configuration.
- A condition is a discriminated union: `text` (required label; plain text in the MVP) or `default` (optional label). Every state has exactly one representation. Future structured conditions (e.g. expressions) will be added as a new variant, without a breaking change.
- An edge leaving a decision without a `condition` is allowed by the schema and reported by a rule.
- Parallel edges (two edges A→B) and self-loops are allowed. Multiple incoming edges into a node mean an implicit merge; the MVP has no merge node type.

### D6. Versioning

- `schemaVersion` belongs to `ProcessDocument`, i.e. to stored data, not to the in-memory model.
- Migrations run when a document is loaded; in memory there is always the current version.
- A document with an unsupported version is rejected (level 1). This prevents silent data loss: by default `z.object()` strips unknown keys, so an older app saving a newer file would destroy data.

### D7. Additive changes

- Adding an optional field does not change `schemaVersion`.
- Removing a field or changing its meaning bumps `schemaVersion` and requires a migration.

## Type sketch

Domain types will be derived from the Zod schemas (`z.infer`). The target shape:

```ts
const NODE_KINDS = ['start', 'end', 'task', 'decision'] as const;
type NodeKind = (typeof NODE_KINDS)[number];

type NodeId = string & { readonly __brand: 'NodeId' };
type EdgeId = string & { readonly __brand: 'EdgeId' };

interface ProcessDocument {
  schemaVersion: 1;
  process: Process;
  layout: DiagramLayout;
}

interface Process {
  id: string;
  name: string;
  description?: string;
  nodes: ProcessNode[];               // ids unique within the collection (level 1)
  edges: ProcessEdge[];               // ids unique within the collection (level 1)
}

interface ProcessNode {
  id: NodeId;
  kind: NodeKind;
  label: string;                      // may be ''
  description?: string;
}

interface ProcessEdge {
  id: EdgeId;
  source: NodeId;                     // may point to no node (level 2)
  target: NodeId;
  condition?: EdgeCondition;
}

type EdgeCondition =
  | { type: 'text'; label: string }
  | { type: 'default'; label?: string };

interface DiagramLayout {
  nodes: Record<NodeId, { x: number; y: number }>;
  edges?: Record<EdgeId, EdgeLayout>; // EdgeLayout shape decided after the diagram library spike
}
```

## Out of scope

- **Number of start and end nodes** is a rule policy, not a model concern (ADR-003). Intended policy: no start = error; more than one start = warning; reachability computed from all starts.
- Shape of `GraphIndex`, `ValidationContext`, and stable issue IDs (ADR-003).
- Structured conditions / an expression language (a future ADR; D5 allows adding them additively).
- Parallel gateways (parallel split/join).
- Node metadata, including `owner` (AI review ADR).
- Shape of `EdgeLayout` (after the diagram library spike).

## Alternatives considered

| Alternative | Reason for rejection |
|---|---|
| `layout` inside `Process` | The validator and the AI would receive presentation data; the separation would rely on convention only |
| `layout: Record<NodeId, …>` without namespacing | Adding edge layout would be a breaking change |
| `schemaVersion` in `Process` | In memory there is always the current version; the field has no runtime purpose |
| Condition as `{ label: string; isDefault?: boolean }` | A default branch without a label cannot be expressed; two representations of the same state; structured conditions would require a breaking change |
| Label and `isDefault` flat on the edge | Unclear meaning of a label on a non-decision edge |
| Open `metadata: Record<string, unknown>` bag | No consumer in the MVP; bags turn into dumping grounds; adding a typed field later is cheap |
| Union type of `ProcessNode` per `kind` | Node kinds do not differ in fields today; changing a node's type would become a transformation |
| Strict schema (e.g. `label.min(1)`, `target` existence) | Prevents saving work in progress and takes data away from validation rules |
| Duplicate IDs as a level 2 problem | The editor never produces them; pointing by ID would be ambiguous; the diagram library cannot render the graph |

## Consequences

**Positive**
- The validator and the AI are independent of the diagram library and of layout, enforced by the compiler.
- An incomplete process can always be saved, and rules report all problems at once.
- Structured conditions and metadata can be added without a migration.
- `GraphIndex` does not need to handle duplicate IDs.

**Negative**
- The type does not guarantee validity: `label` may be empty and `source`/`target` may point to no node. Every consumer (`GraphIndex`, mapper, UI) must handle this.
- `GraphIndex` must skip dangling edges. The `InvalidEdgeReference` rule must therefore work on the raw `Process`, not on the index.
- The mapper must translate branch conditions if the library stores them on the node (Workflow Builder does).
- Layout can drift from the process; consistency rules are needed on load and save.

## Verification

Decision D2 is protected by schema tests. The "must accept" list guards against "fixing" the schema into a strict one.

**The schema must accept:**
- an empty process (zero nodes and edges);
- a process without a start node;
- a process with `name: ""`;
- a node with `label: ""`;
- an edge whose `source` or `target` does not point to an existing node (including `""`);
- a decision with one branch, and a decision edge without a `condition`;
- a condition on an edge leaving a `task`;
- a self-loop (`source === target`);
- two edges between the same pair of nodes;
- a `{ type: 'default' }` condition without a label;
- a layout with an orphaned entry, and a layout with no entry for an existing node.

**The schema must reject:**
- a `schemaVersion` other than the supported one;
- an unknown `kind`;
- an unknown `condition.type`;
- a `{ type: 'text' }` condition without a `label` field;
- an empty process, node or edge `id`;
- a duplicate `id` in `nodes` or in `edges`;
- `nodes` or `edges` that are not arrays.
