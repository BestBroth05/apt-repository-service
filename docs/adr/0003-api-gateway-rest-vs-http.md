# 3. Use REST API (API Gateway v1) instead of HTTP API

- Status: Accepted
- Date: 2026-07-07

## Context

The service exposes `POST /firmware/upload` and `POST /firmware/check`. It is an
OTA firmware distribution service that may later serve a fleet of devices and an
administrative upload path. API Gateway offers two options:

- **HTTP API (v2):** ~70% cheaper, lower latency, simpler; supports JWT and Lambda
  authorizers. Does **not** support API keys/usage plans, request validation, AWS
  WAF or resource policies.
- **REST API (v1):** richer feature set (API keys, usage plans, per-method request
  validation, WAF integration, resource policies, private endpoints) at higher cost.

## Decision

Use **REST API** via `AWS::Serverless::Api`, `REGIONAL` endpoint, stage name bound
to the `Environment` parameter, with X-Ray tracing enabled.

The security and operability features that REST API unlocks are highly relevant to
firmware distribution:

- **Usage plans + API keys** for per-device / per-tenant rate limiting.
- **Request validation** at the gateway for the upload path.
- **AWS WAF** in front of the API (not available for HTTP API).
- **Resource policies** to restrict access by source.

## Consequences

- Slightly higher per-request cost than HTTP API. If `POST /firmware/check` reaches
  very high volume and none of the above features are needed, revisit with a new ADR
  (e.g. put CloudFront in front, or migrate the check path to HTTP API).
- The security roadmap (authorizers, WAF, usage plans) can be implemented without
  changing the API type.
