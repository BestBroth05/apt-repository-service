# Architecture

Serverless management and distribution planes for a private Debian APT repository.
Publishers upload a signed tree; devices consume packages via `apt` through
CloudFront. This service does not sign packages or decide which version a device
should install.

## Diagrams

Detailed Mermaid diagrams (render on GitHub):

| Diagram             | File                                                               |
| ------------------- | ------------------------------------------------------------------ |
| Publishing flow     | [`diagrams/publishing-flow.md`](diagrams/publishing-flow.md)       |
| AWS architecture    | [`diagrams/aws-architecture.md`](diagrams/aws-architecture.md)     |
| Device auth flow    | [`diagrams/device-auth-flow.md`](diagrams/device-auth-flow.md)     |
| Future: device auth | [`diagrams/future-device-auth.md`](diagrams/future-device-auth.md) |

## AWS topology

```mermaid
flowchart LR
  Publisher[Publisher] -->|"POST /repository/upload"| ApiGw[API Gateway REST]
  Publisher -->|"POST /repository/activate"| ApiGw
  Device[Device] -->|"POST /auth/session"| ApiGw
  Device -->|apt via local proxy| CF[CloudFront + OAC]
  ApiGw --> UploadFn[Lambda RepositoryUpload]
  ApiGw --> ActivateFn[Lambda RepositoryActivate]
  ApiGw --> AuthFn[Lambda AuthSession]
  UploadFn -->|presigned PUT| S3[(S3 private bucket)]
  Publisher -->|PUT APT tree| S3
  ActivateFn -->|copy staging to current| S3
  ActivateFn -->|CreateInvalidation| CF
  AuthFn -->|DescribeCertificate| IoT[AWS IoT Core]
  AuthFn -->|GetSecretValue| Secrets[Secrets Manager]
  AuthFn -->|signed cookies| Device
  CF -->|OAC read current/*| S3
  KeyGen[Custom Resource KeyPairGenerator] -.->|deploy time| Secrets
  KeyGen -.->|public key| CF
  Provisioning[Device provisioning] -.->|fleet provisioning| IoT
```

The signing key pair is generated at deploy time (private key → Secrets Manager,
public key → CloudFront Key Group). Optionally, devices obtain short-lived signed
cookies via `/auth/session` after IoT certificate validation. All functions emit
CloudWatch Logs and X-Ray traces.

For a narrative walkthrough of publish → activate → live channel, see
[`publishing-flow.md`](publishing-flow.md).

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
  participant FT as Publisher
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
- [ADR 0009](adr/0009-device-authentication.md) — IoT Core + signed cookies
