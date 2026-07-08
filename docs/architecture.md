# Architecture

Independent, serverless microservice that **hosts and publishes** a private Debian
APT repository. Devices consume firmware via `apt` through CloudFront; this service
does not serve binaries or decide which version to install.

## Diagrams

Detailed Mermaid diagrams (render on GitHub):

| Diagram             | File                                                               |
| ------------------- | ------------------------------------------------------------------ |
| Publishing flow     | [`diagrams/publishing-flow.md`](diagrams/publishing-flow.md)       |
| AWS architecture    | [`diagrams/aws-architecture.md`](diagrams/aws-architecture.md)     |
| Future: device auth | [`diagrams/future-device-auth.md`](diagrams/future-device-auth.md) |

## AWS topology (current milestone)

```mermaid
flowchart LR
  FirmwareTeam[Firmware Team] -->|"POST /repository/upload"| ApiGw[API Gateway REST]
  FirmwareTeam -->|"POST /repository/activate"| ApiGw
  Device[Device - future] -->|"POST /auth/session 501"| ApiGw
  ApiGw --> UploadFn[Lambda RepositoryUpload]
  ApiGw --> ActivateFn[Lambda RepositoryActivate]
  ApiGw --> AuthFn[Lambda AuthSession stub]
  UploadFn -->|presigned PUT| S3[(S3 private bucket)]
  FirmwareTeam -->|PUT APT tree| S3
  ActivateFn -->|copy staging to current| S3
  ActivateFn -->|CreateInvalidation| CF[CloudFront + OAC]
  Device -->|apt via CloudFront - future| CF
  CF -->|OAC read current/*| S3
  KeyGen[Custom Resource KeyPairGenerator] -.->|deploy time| Secrets[Secrets Manager]
  KeyGen -.->|public key| CF
```

The signing key pair is generated at deploy time (private key → Secrets Manager,
public key → CloudFront Key Group). It will be used for signed cookies in the next
milestone. All functions emit CloudWatch Logs and X-Ray traces.

## Code architecture (layers)

```mermaid
flowchart TD
  H["handlers/ (Lambda entry points)"] --> S["services/ (business logic)"]
  S --> I["integrations/ (AWS SDK adapters)"]
  I --> AWS["AWS APIs (S3 / CloudFront / Secrets)"]
  H -.-> Shared["shared/ (http, logging, errors, repo helpers)"]
  S -.-> Shared
  H -.-> Config["config/"]
  S -.-> Config
```

### Layer responsibilities

| Layer          | Location           | Responsibility                                  | May depend on                |
| -------------- | ------------------ | ----------------------------------------------- | ---------------------------- |
| Handlers       | `src/handlers`     | Parse HTTP, delegate to services, format output | services, shared, config     |
| Services       | `src/services`     | Business logic (upload sessions, activation)    | integrations, shared, config |
| Integrations   | `src/integrations` | Thin AWS SDK adapters                           | AWS SDK, shared, config      |
| Shared         | `src/shared`       | HTTP, logging, errors, APT content-type helpers | (none internal)              |
| Config         | `src/config`       | Environment variables from SAM template         | shared (types only)          |
| Infrastructure | `template.yaml`    | All AWS resources as IaC                        | -                            |

Rule of thumb: **handlers never import the AWS SDK**; services never read
`process.env` directly (they use `config`).

## Publishing flow

```mermaid
sequenceDiagram
  participant FT as Firmware Team
  participant G as API Gateway
  participant U as Upload Lambda
  participant S3 as S3
  participant A as Activate Lambda
  participant CF as CloudFront
  FT->>G: POST /repository/upload (x-api-key)
  G->>U: invoke
  U->>S3: write staging/{id}/.session.json
  U-->>FT: publishId + presigned PUT URLs
  FT->>S3: PUT each file to staging/{id}/...
  FT->>G: POST /repository/activate (x-api-key)
  G->>A: invoke
  A->>S3: HEAD each expected file
  A->>S3: copy staging/{id}/* → current/*
  A->>CF: CreateInvalidation /*
  A-->>FT: filesPublished + invalidationId
```

## API contract

The **official API contract** is the OpenAPI 3.1 specification:

- [`docs/openapi/openapi.yaml`](openapi/openapi.yaml)
- Interactive docs: [`docs/swagger/index.html`](swagger/index.html)

See also [`docs/api.md`](api.md) and [`docs/testing.md`](testing.md).

## Related decisions

- [ADR 0008](adr/0008-apt-repository-hosting.md) — APT hosting pivot
- [ADR 0005](adr/0005-security-and-cicd.md) — API Key auth for publish endpoints
- [ADR 0006](adr/0006-signing-keys-custom-resource.md) — Signing keys for cookies
- [ADR 0007](adr/0007-manifest-events-and-loop-prevention.md) — Superseded
