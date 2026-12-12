# ADR-002: Diagram library

- **Status:** Accepted
- **Date:** 2026-12-12
- **Related:** ADR-001 Process domain model (D3 condition, D5 conditions on edges), ADR-003 Validation engine (planned)

## Context

ADR-001 defines a library-independent domain model and leaves the editor library open. It also sets a condition: the chosen library must accept externally assigned IDs and never rewrite them (ADR-001 D3).

The working hypothesis was Workflow Builder SDK 3.0 (`@workflowbuilder/sdk`, React, built on `@xyflow/react` 12). A time-boxed spike mapped a sample `ProcessDocument` into the editor and back through `ProcessDocumentSchema`. The sample contained a decision with two conditional branches, a decision edge without a condition, a node with an empty label, and an edge pointing to a missing node.

## Decision drivers

- ADR-001 D3: external IDs are accepted and never rewritten.
- ADR-001 D2: an incomplete process can always be edited and saved.
- Every element that a validation rule can point at must be visible and editable on the canvas.
- The validator can run after every change, and issues can be shown on nodes.
- The domain model (`packages/core`) stays free of library types.

## Spike results

| Question | Result |
|---|---|
| External IDs kept on load → save | Yes: 12 of 12 node and edge IDs kept, no new IDs |
| Saving an incomplete process | Not blocked: an empty label and a dangling edge were saved; the result passed `ProcessDocumentSchema` |
| Dangling edge (`target` missing) | Kept in the store and in the save payload; not rendered, no warning |
| Decision edge without a condition | Kept in the data but **not rendered**: the decision node has only per-branch source handles (`[React Flow]: Couldn't create edge for source handle id: "source"`) |
| Where conditions live | On the decision node: `data.properties.decisionBranches[] = { id, sourceHandle, label, conditions }`; the edge only holds `sourceHandle` |
| Default branch | No such concept in Workflow Builder |
| IDs of new elements | Nodes and branches: `crypto.randomUUID()`. Edges: derived by xyflow, `xy-edge__<source><sourceHandle>-<target><targetHandle>` |
| Parallel edges A→B | Cannot be drawn with the same handles: xyflow silently drops a connection that already exists |
| Edge geometry | Not stored: `EdgeData = { label?, icon? }`, routing is computed |
| Running the validator on change | Possible: `addNodeChangedListener`, `getStoreNodes()`, `getStoreEdges()` (not tried) |
| Showing issues on a node | Possible: component decorator slot `OptionalNodeContent` receives `nodeId` (not tried) |

## Decisions

### D1. Workflow Builder SDK 3.0 with React

`apps/web` uses `@workflowbuilder/sdk` 3.0 with React. The spike confirms the ADR-001 D3 condition and tolerance for incomplete processes.

ng-diagram (Angular) was not evaluated in a spike: the hypothesis held, so a second spike would not change the decision.

### D2. Workflow Builder is an adapter

- Workflow Builder types (`WorkflowBuilderNode`, `WorkflowBuilderEdge`, `IntegrationDataFormat`) appear only in `apps/web`.
- One mapper in `apps/web` translates `ProcessDocument` ↔ Workflow Builder data. `packages/core` does not know about it.
- The application stores a `ProcessDocument`, never the Workflow Builder payload. The editor uses the `props` integration strategy: `onDataSave` maps the payload back, and the result goes through `ProcessDocumentSchema` like any other input.

### D3. Node kinds

| `kind` | `data.type` | Template (`node.type`) | Extra |
|---|---|---|---|
| `start` | `start` | `start-node` | `isStartNode: true` |
| `task` | `task` | `node` | |
| `end` | `end` | `node` | |
| `decision` | `decision` | `decision-node` | `decisionBranches` |

`data.type` equals `kind`, so mapping is a copy. The node schemas passed to Workflow Builder declare no `required` fields: process rules such as a non-empty label belong to our validator only (ADR-001 D2), not to Workflow Builder's form validation.

### D4. Every edge leaving a decision is a branch

A decision node has no plain source handle, so an edge attached to one is invisible and cannot be fixed by the user. The mapper therefore gives **every** outgoing edge of a decision its own branch, also when the edge has no condition.

| Domain edge | Workflow Builder branch |
|---|---|
| `condition: { type: 'text', label }` | `label` |
| no `condition` | `label: ''` |
| `condition: { type: 'default', label? }` | `label ?? ''` plus `isDefault: true` |

- On load, the branch is derived from the edge: `id = edge.id`, `sourceHandle = 'source:inner:' + edge.id`.
- On save, an edge is matched to its branch by `(source, sourceHandle)`, never by ID: branches created in the editor have their own random IDs.
- A branch with an empty label maps back to an edge **without** a condition. Consequence: `{ type: 'text', label: '' }` becomes "no condition". Accepted: both look the same to the user and are reported by the same rule.
- A branch with no edge has no domain equivalent and is dropped on save.

**Invariant:** the mapper never produces an edge whose `sourceHandle` does not exist on its source node. A React Flow "Couldn't create edge" warning means the mapper is wrong.

### D5. Conditions on edges that do not leave a decision

ADR-001 allows them (a level 2 problem). Workflow Builder has nowhere to show them. The mapper keeps the domain condition in `edge.data.condition` so that it survives a round trip, and the validation rule reports it. It has no UI in the MVP.

Such a condition cannot be created in the editor. It arrives only with a document loaded from outside, for example an imported file or a process proposed by the AI review. Keeping it prevents silent data loss on save. To fix it, the user deletes the edge and draws it again; the new edge has no condition.

### D6. Edge IDs

Edges drawn in the editor get xyflow IDs (`xy-edge__…`), not UUIDs. We accept them as opaque IDs and do not replace them: replacing would break the rule that the editor and the domain use the same IDs (ADR-001 D3).

This refines ADR-001 D3: "generated with `crypto.randomUUID()`" applies to elements created by our code. What D3 actually needs holds: an ID is assigned once, is unique within its collection (xyflow refuses duplicate connections), and is never derived from labels. Known effect: deleting an edge and drawing the same connection again produces the same ID.

### D7. Layout

- `layout.nodes` ↔ node `position`. A node without a layout entry gets an automatic position (ADR-001 D1).
- `layout.edges` stays unused: Workflow Builder stores no edge geometry. `EdgeLayout` (left open in ADR-001) is not defined until a feature needs it.
- The Workflow Builder `layoutDirection` is an editor setting and is not stored in the MVP.

## Verification

**Confirmed in the spike** (after the first draft of this ADR):
1. An extra branch field (`isDefault`) survives editing the branch in the properties panel: a renamed default branch saved as `{ type: 'default', label: <new label> }`.
2. An extra `edge.data.condition` survives load → edit → save.
3. With D4, a decision edge without a condition is rendered and the React Flow warning is gone.

**Mapper tests** (in `apps/web`), round trip `ProcessDocument` → Workflow Builder → `ProcessDocument`:
- all node and edge IDs are kept;
- a decision edge without a condition gets a branch handle that exists on the node;
- `text`, missing and `default` conditions survive;
- a dangling edge, an empty label and a condition on a task edge survive;
- an orphaned layout entry is dropped and a missing one gets a position.

## Alternatives considered

| Alternative | Reason for rejection |
|---|---|
| Store the Workflow Builder payload | Couples stored data to the library; the validator and the AI would need the library's types |
| Custom decision node template with an extra plain source handle | More code to keep in sync with the SDK; only gains a distinction between "no condition" and "empty text condition" that the user cannot see |
| Replace xyflow edge IDs with UUIDs on save | The editor and the domain would use different IDs, so issues could not be pointed at edges in the editor |
| Encode the default branch as a reserved label (e.g. "default") | Collides with a user label; an extra branch field works (see Verification) |
| Workflow Builder form validation (`required: ['label']`) for process rules | Two sources of truth for the same rule; our validator is the only one |

## Consequences

**Positive**
- The domain model, the validator and the AI do not depend on the editor library.
- Every state ADR-001 calls normal during editing is visible and fixable on the canvas.
- The editor can be replaced by rewriting one mapper.

**Negative**
- The mapper carries real logic (branches, handles, conditions) and needs its own tests.
- An empty text condition collapses into "no condition".
- Parallel edges with the same handles can be loaded but not drawn.
- Branches without an edge are lost on save.
- `isDefault` and `edge.data.condition` are not part of the SDK's documented contract; an SDK upgrade could drop them silently. Mapper unit tests do not catch this (they do not run the editor); re-run the spike checks when upgrading the SDK.
