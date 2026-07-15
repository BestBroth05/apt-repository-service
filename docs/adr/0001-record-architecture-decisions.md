# 1. Record architecture decisions

- Status: Accepted
- Date: 2026-07-07

## Context

This project is delivered as a professional, self-contained artifact. The same
infrastructure template will later be handed to the customer to deploy in their
own AWS account. Future engineers (ours and the customer's) need to understand
_why_ the architecture looks the way it does, not just _what_ it is.

## Decision

We will use Architecture Decision Records (ADRs), as described by Michael Nygard,
to capture significant, hard-to-reverse decisions. Each ADR is an immutable,
numbered Markdown file under `docs/adr/`. When a decision is revisited, we add a
new ADR that supersedes the previous one rather than editing history.

## Consequences

- Decisions and their rationale are versioned alongside the code.
- Onboarding and customer handover are faster and less ambiguous.
- A small, ongoing documentation discipline is required from contributors.
