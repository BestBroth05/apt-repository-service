# Architecture

OTA Firmware Service is an **independent, serverless microservice** that manages
Over-The-Air (OTA) updates for a Bootloader. It has no dependency on the customer's
main (Python) backend and is deployed entirely via AWS SAM / CloudFormation.

## AWS topology (current milestone)

```mermaid
flowchart LR
  Client[Client / Device] -->|"POST /firmware/upload"| ApiGw[API Gateway REST]
  Client -->|"POST /firmware/check"| ApiGw
  ApiGw --> UploadFn[Lambda FirmwareUpload]
  ApiGw --> CheckFn[Lambda FirmwareCheck]
  UploadFn --> Logs[CloudWatch Logs]
  CheckFn --> Logs
  UploadFn -.->|traces| XRay[AWS X-Ray]
  CheckFn -.->|traces| XRay
```

Not yet provisioned (future milestones): S3, CloudFront + OAC, CloudFront signed
URLs, Secrets Manager, custom IAM and authorizers.

## Code architecture (layers)

The codebase enforces a one-directional dependency flow. Handlers are thin; all
logic lives outside them.

```mermaid
flowchart TD
  H["handlers/ (Lambda entry points)"] --> S["services/ (business logic)"]
  S --> I["integrations/ (AWS SDK adapters)"]
  I --> AWS["AWS APIs (S3 / CloudFront / Secrets - future)"]
  H -.-> Shared["shared/ (http, logging, errors)"]
  S -.-> Shared
  H -.-> Config["config/"]
  S -.-> Config
```

### Layer responsibilities

| Layer            | Location             | Responsibility                                                        | May depend on            |
| ---------------- | -------------------- | --------------------------------------------------------------------- | ------------------------ |
| Handlers         | `src/handlers`       | Parse/validate the HTTP request, delegate to a service, format output | services, shared, config |
| Services         | `src/services`       | Business/domain logic. Pure and testable                              | integrations, shared, config |
| Integrations     | `src/integrations`   | Thin adapters around AWS SDK clients (I/O only)                       | AWS SDK, shared, config  |
| Shared           | `src/shared`         | Cross-cutting utilities: HTTP responses, logging, errors              | (none internal)          |
| Config           | `src/config`         | Load/validate configuration from environment variables               | shared (types only)      |
| Infrastructure   | `template.yaml`      | All AWS resources as Infrastructure as Code                           | -                        |

Rule of thumb: **handlers never import the AWS SDK and never contain business
logic**; services never read `process.env` directly (they use `config`).

## Request flow

```mermaid
sequenceDiagram
  participant C as Client
  participant G as API Gateway (REST)
  participant H as Lambda handler
  participant S as FirmwareService
  C->>G: POST /firmware/{upload|check}
  G->>H: Proxy event (invoke)
  H->>H: parseJsonBody(event)
  H->>S: prepareUpload() / checkForUpdate()
  S-->>H: example DTO (no business logic yet)
  H-->>G: HTTP 200 + JSON
  G-->>C: HTTP 200 + JSON
```

## Infrastructure as Code principles

- No resource is created manually in the AWS console.
- The template is **account-agnostic**: no account IDs, ARNs or bucket names are
  hard-coded. Everything environment-specific is a `Parameter` with a default.
- Resource names are derived from `${ProjectName}-${Environment}` so multiple
  environments/accounts never collide.
- The same `template.yaml` is deployed to the developer account today and delivered
  to the customer to deploy unchanged.

## Roadmap (next milestones)

1. **S3** firmware bucket (private, versioned, encrypted) + lifecycle rules.
2. **CloudFront + Origin Access Control (OAC)** for firmware delivery.
3. **CloudFront signed URLs**, Public Keys and Key Groups for authorized downloads.
4. **Secrets Manager** for signing keys/credentials, with least-privilege IAM.
5. **AuthN/AuthZ** on the API (authorizer) + API keys/usage plans + AWS WAF.
6. **CloudWatch alarms/dashboards** and, if needed, AWS Lambda Powertools.

Each milestone will be added to `template.yaml` (IaC only) and documented with a new
ADR under `docs/adr/`.

## Decision records

See [`docs/adr/`](./adr) for the rationale behind the key decisions (language and
bundling, API type, runtime/observability, security and CI/CD).
