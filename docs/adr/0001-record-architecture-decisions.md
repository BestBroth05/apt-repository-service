# 1. Record architecture decisions

- Status: Accepted
- Date: 2026-07-07

## Context

This project is a self-contained artifact with an account-agnostic SAM template.
Future contributors need to understand _why_ the architecture looks the way it
does, not just _what_ it is.

## Decision

We will use Architecture Decision Records (ADRs), as described by Michael Nygard,
to capture significant, hard-to-reverse decisions. Each ADR is an immutable,
numbered Markdown file under `docs/adr/`. When a decision is revisited, we add a
new ADR that supersedes the previous one rather than editing history.

## Consequences

- Decisions and their rationale are versioned alongside the code.
- Onboarding for new contributors is faster and less ambiguous.
- A small, ongoing documentation discipline is required from contributors.
