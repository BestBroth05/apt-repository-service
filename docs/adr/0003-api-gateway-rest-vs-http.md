# 3. Use REST API (API Gateway v1) instead of HTTP API

- Status: Accepted
- Date: 2026-07-07
- Updated: 2026-07-07 (APT repository pivot)

## Context

The service exposes `POST /repository/upload`, `POST /repository/activate`, and
`POST /auth/session` (stub). It hosts a private Debian APT repository and provides
a management API for the firmware team. API Gateway offers two options:

- **HTTP API (v2):** ~70% cheaper, lower latency, simpler; supports JWT and Lambda
  authorizers. Does **not** support API keys/usage plans, request validation, AWS
  WAF or resource policies.
- **REST API (v1):** richer feature set (API keys, usage plans, per-method request
  validation, WAF integration, resource policies, private endpoints) at higher cost.

## Decision

Use **REST API** via `AWS::Serverless::Api`, `REGIONAL` endpoint, stage name bound
to the `Environment` parameter, with X-Ray tracing enabled.

The security and operability features that REST API unlocks are highly relevant to
repository publishing:

- **Usage plans + API keys** for protecting `/repository/*` endpoints (implemented).
- **Request validation** at the gateway (future enhancement).
- **AWS WAF** in front of the API (not available for HTTP API).
- **Resource policies** to restrict access by source.

## Consequences

- Slightly higher per-request cost than HTTP API. Publish traffic is low-volume
  (firmware releases), so cost impact is negligible.
- The security roadmap (IoT device auth, WAF) can be implemented without changing
  the API type.
