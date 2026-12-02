# AI Process Reviewer

Guidance for AI coding agents (Claude Code) working in this repository.

## Working rules
- Implement only the scope of the task. If something is not settled by an ADR or by the task, stop and ask — do not guess.
- Do not commit. A human maintainer reviews and commits every change.
- Do not add dependencies without justifying them in your final report.
- Everything in this repository is in English: code, tests, comments, and documentation.

## Architecture
- Architectural decisions live in `docs/adr/`. An ADR takes precedence over intuition and "best practices".
- Dependency direction: `apps/* → packages/core`; `packages/core` depends on nothing except `zod`.

## Domain model — rule D2 (ADR-001)
- The Zod schema checks DOCUMENT validity only (level 1): types, non-empty and unique own IDs, known `kind` and `condition.type`, supported `schemaVersion`.
- Do NOT add PROCESS rules to the schema (level 2): non-empty labels (`.min(1)`), existence of `source`/`target`, number of start nodes, decision branches. These belong to validation rules.
- The "must accept" tests protect this decision. Never change them to make an implementation pass.

## Commands
- `pnpm install`
- `pnpm test`
- `pnpm typecheck`
