# AI Process Reviewer

Review business process diagrams with a **deterministic graph validator** and an **AI semantic reviewer** — side by side, linked to the elements on the diagram.

> **Status: early development.** The domain model is defined and the workspace is set up. The editor, the validation engine and the AI review are in progress — see the [roadmap](#roadmap).

## What it does

- **Edit** process diagrams built from start, task, decision and end nodes in an interactive editor.
- **Validate** the structure deterministically: unreachable steps, dead ends, missing decision branches, broken connections, loops with no way out.
- **Review** the meaning with an LLM: ambiguous steps, missing exception paths, inconsistent branch conditions, gaps that need business context.
- **Report** both in one place, with every finding pointing at a specific node or edge.

## Design principles

1. **Deterministic first, AI second.** If a graph algorithm can find a problem, an LLM should not be asked to. The AI focuses on what algorithms cannot judge.
2. **AI output is untrusted input.** Responses are schema-validated, every referenced node and edge is checked to exist, and the app works fully without an LLM.
3. **A library-independent domain model.** The validator and the AI review work on a plain `Process` model, never on the diagram library's internal format.
4. **Invalid processes are first-class.** A process under construction is almost always incomplete. Validation reports problems; it never blocks editing or saving.

## Architecture

```text
apps/web (planned)          packages/core               apps/api (planned)
diagram editor UI   ───►    domain model         ◄───   thin API, keeps the
                            validation engine           LLM API key server-side
                            AI review logic
                            (no runtime deps except zod)
```

- `packages/core` is pure TypeScript with no I/O, shared by the browser and the server.
- The editor talks to the domain model through a single mapper, so the diagram library can be replaced without touching validation or AI review.

## Roadmap

- [x] Domain model — [ADR-001](docs/adr/001-domain-model.md)
- [ ] Document schema (Zod) with tests
- [ ] Diagram editor — Workflow Builder SDK + React, under evaluation
- [ ] Deterministic validation engine
- [ ] AI semantic review with structured output and grounding
- [ ] Unified issue report linked to the diagram
- [ ] Evaluation set for measuring AI review quality

## Tech stack

- **Now:** TypeScript, pnpm workspaces, Zod, Vitest
- **Planned:** React, [Workflow Builder SDK](https://www.workflowbuilder.io/), a Node.js API, Playwright

## Getting started

Requirements: Node.js 22+, pnpm 10 (via [Corepack](https://nodejs.org/api/corepack.html)).

```bash
corepack enable
pnpm install
pnpm test
pnpm typecheck
```

## Project structure

```text
docs/adr/         Architecture Decision Records
packages/core/    Domain model, validation and AI review logic
```

## Architecture decisions

Significant decisions are recorded as [Architecture Decision Records](docs/adr/):

| ADR | Title | Status |
|---|---|---|
| [001](docs/adr/001-domain-model.md) | Process domain model | Accepted |
| 002 | Diagram library | Planned |
| 003 | Validation engine | Planned |

## AI-assisted development

This project is built with an AI coding agent ([Claude Code](https://claude.com/claude-code)). Architectural decisions are made by a human and recorded as ADRs; the agent implements small, test-verified tasks within those decisions. The rules the agent follows are in [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE)
