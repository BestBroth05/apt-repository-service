# APT Repository Service

Independent, serverless microservice to **host and publish** a private Debian APT
repository, built with **AWS SAM** and defined entirely as **Infrastructure as Code
(IaC)**.

This service is fully decoupled from any main backend: it is deployed on its own via
a single, account-agnostic CloudFormation/SAM template. The same `template.yaml` is
used in the developer account today and delivered to the customer to deploy unchanged
in their own AWS account.

> Status: the **management plane** is implemented — presigned staging uploads and
> atomic repository activation with CloudFront invalidation. The **distribution
> plane** (CloudFront + S3 + OAC) is configured for APT delivery. Device
> authentication (`POST /auth/session`) with CloudFront signed cookies and a
> reference device agent. See [Publishing flow](#publishing-flow) and the [Roadmap](#roadmap).

## Table of contents

- [Architecture](#architecture)
- [Project structure](#project-structure)
- [API Documentation](#api-documentation)
- [Diagrams](#diagrams)
- [Testing](#testing)
- [Handoff guides](#handoff-guides)
- [Publishing flow](#publishing-flow)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Template parameters](#template-parameters)
- [CI/CD](#cicd)
- [Security notes](#security-notes)
- [Roadmap](#roadmap)

## Architecture

Three REST endpoints form the **management plane**:

- `POST /repository/upload` — presigned S3 PUT URLs for staging (API Key)
- `POST /repository/activate` — validate, publish to `current/`, invalidate CDN (API Key)
- `POST /auth/session` — device authentication (IoT certificate → signed cookies)

The **distribution plane** is CloudFront + private S3 + OAC. Devices consume the
APT repository through CloudFront (not through this API). A deploy-time custom
resource generates the CloudFront signing key pair for future signed cookies.

The code follows a strict layered architecture (`handlers -> services ->
integrations`, with `shared` and `config` as cross-cutting concerns).

For diagrams and ADRs, see [`docs/architecture.md`](docs/architecture.md),
[`docs/diagrams/`](docs/diagrams/), and [`docs/adr/`](docs/adr).

## Project structure

```text
.
├── .github/workflows/       # CI (validate/build) and Deploy (OIDC, manual) pipelines
├── docs/
│   ├── architecture.md       # Architecture overview and diagrams
│   ├── api.md                # Pointer to OpenAPI contract
│   ├── diagrams/             # Mermaid architecture diagrams
│   ├── testing.md            # Manual smoke test procedure
│   ├── handoff/              # Customer deploy + firmware/manufacturing handoff
│   │   └── es/               # Spanish customer deliverables
│   ├── openapi/openapi.yaml  # Authoritative API contract (OpenAPI 3.1)
│   ├── swagger.cjs           # Loads OpenAPI YAML (swagger-ui-express)
│   ├── swagger-server.cjs    # Local Swagger UI server
│   ├── swagger/index.html    # Static fallback Swagger UI
│   └── adr/                  # Architecture Decision Records (0001-0009)
├── postman/                  # Postman collection + environment for smoke tests
├── events/                   # Sample API Gateway events for `sam local invoke`
├── src/
│   ├── handlers/             # Lambda entry points (thin adapters)
│   │   ├── repository-upload/  # POST /repository/upload
│   │   ├── repository-activate/# POST /repository/activate
│   │   ├── auth-session/       # POST /auth/session (IoT → signed cookies)
│   │   └── keypair-generator/  # CFN custom resource -> signing key pair
│   ├── services/             # Business/domain logic
│   │   ├── repository/       # Upload sessions and activation
│   │   └── access/           # Device auth stub
│   ├── integrations/         # AWS SDK adapters (s3, cloudfront, secrets)
│   ├── shared/               # http helpers, logging, errors, APT content-types
│   └── config/               # Typed configuration from environment variables
├── tests/unit/               # Vitest unit tests
├── template.yaml             # Infrastructure as Code (SAM/CloudFormation)
├── samconfig.toml            # SAM CLI convenience config (developer account)
├── package.json
├── tsconfig.json
├── eslint.config.mjs
└── .prettierrc.json
```

## API Documentation

The **authoritative API contract** is the OpenAPI 3.1 specification:

| Resource     | Path                                                     |
| ------------ | -------------------------------------------------------- |
| OpenAPI spec | [`docs/openapi/openapi.yaml`](docs/openapi/openapi.yaml) |
| Swagger UI   | `GET /swagger` (public API URL) or `npm run docs:serve` locally |

### View docs

**Deployed (public URL, no API key):**

```text
https://{apiId}.execute-api.{region}.amazonaws.com/{stage}/swagger
```

Stack output: `SwaggerUiUrl`

**Local:**

```bash
npm run docs:serve
# Open http://localhost:8080/swagger/
```

Validate the spec:

```bash
npm run openapi:lint
```

Quick reference:

| Method | Path                   | Description                             | Auth    |
| ------ | ---------------------- | --------------------------------------- | ------- |
| POST   | `/repository/upload`   | Create upload session (presigned URLs)  | API Key |
| POST   | `/repository/activate` | Publish staged tree to live prefix      | API Key |
| POST   | `/auth/session`        | Device auth (IoT cert → signed cookies) | None    |
| GET    | `https://{cf}/{path}`  | Download APT object via CloudFront      | Cookies |

See [`docs/api.md`](docs/api.md) for details.

## Diagrams

Mermaid diagrams (auto-render on GitHub):

| Diagram                                                                      | Description                              |
| ---------------------------------------------------------------------------- | ---------------------------------------- |
| [`docs/diagrams/publishing-flow.md`](docs/diagrams/publishing-flow.md)       | Upload → staging → activate → live       |
| [`docs/diagrams/aws-architecture.md`](docs/diagrams/aws-architecture.md)     | AWS components and data flow             |
| [`docs/diagrams/device-auth-flow.md`](docs/diagrams/device-auth-flow.md)     | Device auth + signed cookies (current)   |
| [`docs/diagrams/future-device-auth.md`](docs/diagrams/future-device-auth.md) | Historical planning diagram (superseded) |

## Testing

Manual smoke test procedure: [`docs/testing.md`](docs/testing.md)  
Postman collection: [`postman/`](postman/)

Device agent for Raspberry Pi: [`examples/device-agent/`](examples/device-agent/)

Covers upload session creation, presigned PUT uploads, activation, S3 verification,
CloudFront invalidation, and expected download behavior.

## Handoff guides

For **customer deployment** and **team onboarding** (firmware + manufacturing):

| Guide | Audience |
| ----- | -------- |
| [`docs/handoff/customer-deployment.md`](docs/handoff/customer-deployment.md) | Customer DevOps — deploy in their AWS account (English) |
| [`docs/handoff/firmware-and-device-config.md`](docs/handoff/firmware-and-device-config.md) | Firmware + manufacturing — secrets, flash vars, checklists (English) |

### Documentación para el cliente (español)

| Guía | Audiencia |
| ---- | --------- |
| [`docs/handoff/es/despliegue-cliente.md`](docs/handoff/es/despliegue-cliente.md) | DevOps — despliegue en cuenta AWS |
| [`docs/handoff/es/firmware-y-dispositivos.md`](docs/handoff/es/firmware-y-dispositivos.md) | Firmware + manufactura — entrega y flasheo |

Índice: [`docs/handoff/es/README.md`](docs/handoff/es/README.md)

## Publishing flow

```text
Firmware Team
     ↓
POST /repository/upload  (x-api-key)
     ↓
Presigned S3 PUT URLs  →  staging/{publishId}/...
     ↓
PUT each file directly to S3
     ↓
POST /repository/activate  (x-api-key)
     ↓
Validate + copy staging → current + CloudFront invalidation
     ↓
Repository live at CloudFront (devices use apt — future milestone)
```

Key design points:

- **S3 layout:** `staging/{publishId}/...` for in-progress uploads;
  `current/...` for the live APT tree (CloudFront `OriginPath: /current`).
- **Firmware team owns signing:** GPG-signed Release/InRelease/Packages are
  uploaded as-is; this service only hosts and publishes.
- **Atomic activation:** all staged files are validated before any copy to `current/`.
- **Private delivery:** bucket blocks public access; CloudFront reads via OAC.

## Prerequisites

- **Node.js 22.x** (see [`.nvmrc`](.nvmrc); run `nvm use`).
- **npm 10+**.
- **AWS SAM CLI** (`sam --version`).
- **AWS CLI v2** configured with credentials for deployment.
- **Docker** (optional) — only for `sam local start-api` / `sam local invoke`.

## Getting started

```bash
nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run validate
npm run build
```

## Local development

```bash
npm run local:upload
npm run local:activate
npm run local:auth
npm run local:api
```

## Deployment

```bash
sam build
sam deploy --guided     # first time
sam deploy              # subsequent deploys
```

After deploy, retrieve the API key value:

```bash
aws apigateway get-api-key --api-key <ApiKeyId from stack output> --include-value
```

Stack outputs include `RepositoryUploadEndpoint`, `RepositoryActivateEndpoint`,
`RepositoryBucketName`, `DistributionDomainName`, and `ApiKeyId`.

## Template parameters

| Parameter                         | Default                | Description                                   |
| --------------------------------- | ---------------------- | --------------------------------------------- |
| `ProjectName`                     | `apt-repository-service` | Resource naming prefix and tags               |
| `Environment`                     | `dev`                  | `dev` \| `staging` \| `prod`; API stage name  |
| `Owner`                           | `apt-platform-team`    | `Owner` tag value                             |
| `LogLevel`                        | `info`                 | Lambda log verbosity                          |
| `LogRetentionInDays`              | `30`                   | CloudWatch Logs retention                     |
| `UploadUrlTtlSeconds`             | `900`                  | TTL for presigned staging upload URLs         |
| `CloudFrontPriceClass`            | `PriceClass_100`       | Edge coverage vs cost                         |
| `NoncurrentVersionExpirationDays` | `90`                   | Retention for superseded S3 object versions   |
| `StagingExpirationDays`           | `7`                    | Expiration for incomplete `staging/*` uploads |
| `SessionCookieTtlSeconds`         | `3600`                 | TTL for CloudFront signed cookies             |

## CI/CD

- **`ci.yml`** — on push/PR to `main`: typecheck, lint, tests, `sam validate --lint`, `sam build`.
- **`deploy.yml`** — manual `workflow_dispatch` with GitHub OIDC (see [ADR 0005](docs/adr/0005-security-and-cicd.md)).

## Security notes

- **Repository endpoints** require an API key (`x-api-key`) via API Gateway usage plan.
- **Device auth** uses IoT certificate validation; `/auth/session` is unauthenticated (consider WAF for production).
- IAM: scoped inline policies per function (least privilege).
- S3: public access blocked, SSE-S3, TLS enforced, OAC-only reads from CloudFront.
- Signing private key: Secrets Manager only; generated at deploy time by custom resource.

## Roadmap

Delivered:

- [x] APT repository hosting (S3 `current/` + CloudFront + OAC).
- [x] Management plane: upload sessions + atomic activation + invalidation.
- [x] API Key + Usage Plan for publish endpoints.
- [x] OpenAPI 3.1 contract + Swagger UI.
- [x] CloudFront signing key pair + signed cookies.
- [x] AWS IoT Core device identity (policy + fleet provisioning template).
- [x] `POST /auth/session` — CloudFront signed cookies.
- [x] Reference device agent (`examples/device-agent/`).
- [x] E2E smoke tests including revocation (`docs/testing.md`).

Future enhancements:

- [ ] mTLS or challenge-response for stronger device proof-of-possession.
- [ ] AWS WAF rate limiting on `/auth/session`.
- [ ] CloudWatch alarms/dashboards.

Each item is delivered as IaC in `template.yaml` and documented with an ADR.
