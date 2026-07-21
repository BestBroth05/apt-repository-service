# APT Repository Service

Serverless TypeScript service that stores immutable Debian APT repository
snapshots in Amazon S3, promotes a selected publish to a live channel, and
distributes files through CloudFront.

The project is defined entirely as AWS SAM / CloudFormation infrastructure and
exposes a small management API for publishers. Device download access through
IoT certificate validation and CloudFront signed cookies is implemented as an
optional capability.

## Problem

Teams that ship packages as a Debian APT repository need more than a public S3
bucket:

- Upload a full signed tree without coupling packaging to the hosting stack
- Activate one tree as the live channel
- Keep the live objects private while still serving them at the edge
- Inspect what was published and invalidate CDN caches after promotion
- Optionally authenticate devices before they can download

This repository implements that management and distribution plane.

## Capabilities

| Capability | Status |
| ---------- | ------ |
| Create a publish session with presigned S3 upload URLs | Implemented |
| Activate a staged tree onto the live `current/` prefix | Implemented |
| CloudFront distribution with OAC over private S3 | Implemented |
| CloudFront invalidation on activate | Implemented |
| API key protection for management endpoints | Implemented |
| OpenAPI 3.1 contract + Swagger UI | Implemented |
| Optional IoT certificate → signed cookie session | Implemented |
| Reference device agent example | Implemented |
| Unit tests + CI validation (lint, typecheck, SAM) | Implemented |

## Architecture

Two planes:

1. **Management plane** — API Gateway + Lambda. Publishers authenticate with an
   API key and call upload/activate.
2. **Distribution plane** — private S3 + CloudFront (OAC). Devices fetch APT
   objects from CloudFront, not from the management API.

```mermaid
flowchart LR
  Publisher[Publisher] -->|x-api-key| APIGW[API Gateway]
  Device[Device] -->|optional /auth/session| APIGW
  Device -->|apt download| CF[CloudFront + OAC]
  APIGW --> Upload[Upload Lambda]
  APIGW --> Activate[Activate Lambda]
  APIGW --> Auth[Auth Session Lambda]
  Upload -->|presigned PUT| S3[(S3 bucket)]
  Publisher -->|PUT files| S3
  Activate -->|promote to current/| S3
  Activate -->|invalidate| CF
  Auth -->|DescribeCertificate| IoT[IoT Core]
  Auth -->|signed cookies| Device
  CF -->|read current/*| S3
```

Code layout:

```text
handlers → services → integrations
             ↘ shared / config
```

Handlers parse HTTP. Services own publish/activation rules. Integrations wrap
AWS SDK clients. Details: [`docs/architecture.md`](docs/architecture.md),
[`docs/adr/`](docs/adr/).

## Publishing lifecycle

```mermaid
sequenceDiagram
  participant P as Publisher
  participant API as API Gateway
  participant S3 as S3
  participant CF as CloudFront
  P->>API: POST /repository/upload
  API-->>P: publishId + presigned PUT URLs
  P->>S3: PUT each APT file to staging/{publishId}/
  P->>API: POST /repository/activate
  API->>S3: validate + copy to current/
  API->>CF: CreateInvalidation
  API-->>P: filesPublished + invalidationId
```

Narrative and storage prefixes: [`docs/publishing-flow.md`](docs/publishing-flow.md).

Key behaviors:

- The publisher owns GPG signing offline; this service only hosts and promotes.
- Activation validates every expected file before copying to `current/`.
- CloudFront `OriginPath` is `/current`.

## Technology stack

- TypeScript (Node.js 22, ARM64 Lambdas)
- AWS SAM / CloudFormation
- Amazon S3, CloudFront, API Gateway, Secrets Manager
- Optional: AWS IoT Core (device certificates)
- Vitest, ESLint, Prettier, Redocly OpenAPI lint
- GitHub Actions CI (no AWS credentials required for validate/build)

## Repository structure

```text
.
├── .github/workflows/     # CI and optional OIDC deploy
├── docs/
│   ├── architecture.md
│   ├── publishing-flow.md
│   ├── api.md
│   ├── testing.md
│   ├── openapi/openapi.yaml
│   ├── diagrams/
│   └── adr/
├── examples/device-agent/ # optional Raspberry Pi proxy example
├── events/                # sam local invoke payloads
├── postman/               # smoke-test collection
├── src/
│   ├── handlers/
│   ├── services/
│   ├── integrations/
│   ├── shared/
│   └── config/
├── tests/unit/
├── template.yaml
├── samconfig.toml
├── .env.example
├── CONTRIBUTING.md
└── SECURITY.md
```

## API overview

Authoritative contract: [`docs/openapi/openapi.yaml`](docs/openapi/openapi.yaml).

| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| `POST` | `/repository/upload` | API key | Create publish + presigned URLs |
| `POST` | `/repository/activate` | API key | Promote publish to live channel |
| `POST` | `/auth/session` | IoT certificate id | Optional signed cookies |
| `GET` | `https://{cfDomain}/{objectKey}` | Signed cookies | APT object download |
| `GET` | `/swagger` | None | Swagger UI |

Local docs: `npm run docs:serve` → http://localhost:8080/swagger/

## Example workflow

Fictional data only. Replace placeholders with your stack outputs.

```bash
API_BASE='https://example.execute-api.us-east-1.amazonaws.com/dev'
API_KEY='replace-me'

# 1) Create a publish session
curl -sS -X POST "$API_BASE/repository/upload" \
  -H "x-api-key: $API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "files": [
      {"path": "stable/dists/stable/InRelease"},
      {"path": "stable/pool/main/d/demo-package/demo-package_1.0.0_arm64.deb"}
    ]
  }' | tee upload.json

# 2) PUT each file to its uploadUrl with the returned Content-Type
# 3) Activate
PUBLISH_ID=$(jq -r .publishId upload.json)
curl -sS -X POST "$API_BASE/repository/activate" \
  -H "x-api-key: $API_KEY" \
  -H 'Content-Type: application/json' \
  -d "{\"publishId\":\"$PUBLISH_ID\"}"
```

Full smoke procedure: [`docs/testing.md`](docs/testing.md).  
Postman: [`postman/`](postman/).

## Local development

```bash
nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run openapi:lint
npm run validate
npm run build
```

SAM local helpers:

```bash
npm run local:upload
npm run local:activate
npm run local:auth
npm run local:api
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Environment configuration

Runtime configuration is injected by SAM from `template.yaml`. For documentation
and local tooling, copy [`.env.example`](.env.example) and fill placeholders only.
Never commit real keys, ARNs from personal accounts, or certificate material.
`.gitignore` excludes `.env` and key files.

## Testing

| Command | Purpose |
| ------- | ------- |
| `npm test` | Unit tests (Vitest) |
| `npm run test:coverage` | Coverage report |
| `npm run lint` / `typecheck` | Static checks |
| `npm run openapi:lint` | OpenAPI validation |
| `npm run validate` / `build` | SAM template validate + build |

Manual end-to-end checks against a deployed stack are documented in
[`docs/testing.md`](docs/testing.md). Those steps need AWS credentials for your
own account; this repository does not ship production credentials.

## Deployment

```bash
sam build
sam deploy --guided   # first deploy
sam deploy            # later deploys
```

Capture stack outputs (`ApiBaseUrl`, `ApiKeyId`, `RepositoryBucketName`,
`DistributionDomainName`, …), then retrieve the API key value:

```bash
aws apigateway get-api-key --api-key <ApiKeyId> --include-value --query value --output text
```

### Template parameters (defaults)

| Parameter | Default | Notes |
| --------- | ------- | ----- |
| `ProjectName` | `apt-repository-service` | Resource naming prefix |
| `Environment` | `dev` | Also API stage name |
| `Owner` | `apt-platform-team` | Tagging |
| `UploadUrlTtlSeconds` | `900` | Presigned URL TTL |
| `SessionCookieTtlSeconds` | `3600` | Signed cookie TTL |
| `CloudFrontPriceClass` | `PriceClass_100` | Edge footprint vs cost |

CI: `.github/workflows/ci.yml` runs on `main` without AWS secrets. Deploy via
OIDC is optional (`deploy.yml`); see ADR 0005.

## Security considerations

- Management endpoints require `x-api-key` + usage plan.
- Bucket is private; CloudFront reads via OAC only.
- Object key validation rejects unsafe paths before presigning.
- Signing keys are generated at deploy time and stored in Secrets Manager.
- `/auth/session` is reachable without an API key by design; rate-limit it (for
  example with WAF) before exposing it broadly.

More detail: [`SECURITY.md`](SECURITY.md).

## Design decisions

- **Publish then activate** keeps packaging offline and makes promotion explicit.
- **Presigned uploads** avoid proxying large `.deb` files through Lambda.
- **Layered modules** keep handlers free of AWS SDK imports.
- **SAM single template** keeps the demo deployable without a separate backend.
- **Signed cookies + IoT** demonstrate private APT delivery without baking
  credentials into package indexes.

Trade-offs and alternatives are recorded under [`docs/adr/`](docs/adr/).

## Current limitations

- No publish list/get/delete management API in this branch (upload + activate only).
- `/auth/session` has no built-in WAF or mTLS proof-of-possession.
- APT metadata signing remains an offline publisher responsibility.
- License status is pending manual review (no open-source license claimed yet).
- CloudFormation logical IDs still use older `Firmware*` names in `template.yaml`
  even though the public project name is APT Repository Service.

## Roadmap

- [ ] Stronger device proof-of-possession (mTLS or challenge-response)
- [ ] WAF rate limits on `/auth/session`
- [ ] CloudWatch alarms/dashboards as IaC
- [ ] Rename remaining `Firmware*` logical IDs for naming consistency
- [ ] License decision after ownership review

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

License status is **pending manual review**. This repository currently has no
`LICENSE` file. No MIT, Apache, or other open-source license is claimed here.
