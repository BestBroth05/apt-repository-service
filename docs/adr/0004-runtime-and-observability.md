# 4. Runtime and observability defaults

- Status: Accepted
- Date: 2026-07-07

## Context

Even before business logic exists, an enterprise-grade skeleton should embed sound
operational defaults so they do not have to be retrofitted later.

## Decision

Applied via `Globals` and per-resource properties in `template.yaml`:

- **Architecture: `arm64` (Graviton).** ~20% better price/performance vs x86 for
  typical Node.js workloads.
- **Tracing: X-Ray `Active`** on functions and the API. Low cost, high value for
  distributed debugging.
- **Explicit CloudWatch Log Groups** (`AWS::Logs::LogGroup`) with a configurable
  `RetentionInDays` (default 30) instead of relying on Lambda's auto-created,
  never-expiring log groups. This controls cost and is reproducible across accounts.
- **Structured JSON logging** via a small in-house logger (`src/shared/logging`)
  so logs are queryable in CloudWatch Logs Insights. AWS Lambda Powertools is the
  documented upgrade path if metrics/tracing correlation becomes a requirement.
- **Sensible function sizing:** `MemorySize: 256`, `Timeout: 10s` as safe defaults,
  tunable per function later.

### Not enabled (deliberately)

- **API Gateway access/execution logging is disabled** for now. Enabling it requires
  an account-level API Gateway CloudWatch Logs role (`AWS::ApiGateway::Account`),
  which is a global, account-wide resource. Depending on it would conflict with the
  goal of "the customer only runs deploy" and could clash with existing account
  configuration. Lambda logs + X-Ray provide sufficient observability at this stage.
  This can be added later behind a parameter/condition.

## Consequences

- Predictable cost (log retention) and good baseline observability from day one.
- The skeleton stays fully self-deployable across independent AWS accounts.
