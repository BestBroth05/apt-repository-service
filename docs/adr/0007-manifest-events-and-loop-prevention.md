# 7. Event-driven manifests and S3 notification loop prevention

- Status: **Superseded** by [ADR 0008](0008-apt-repository-hosting.md)
- Date: 2026-07-07

## Context

This ADR documented an event-driven manifest builder and S3 notification loop
prevention for a legacy update-check flow. That architecture was **removed** when
the project pivoted to APT repository hosting (see ADR 0008).

## Decision (historical)

The manifest builder, S3 `ObjectCreated` notifications, and dedicated manifest
prefix are no longer part of the system. No S3 event triggers remain on the
repository bucket.

## Consequences

- This document is retained for historical reference only.
- Do not reintroduce S3 notifications without a new ADR.
