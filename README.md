# OTA Firmware Service

Independent, serverless microservice to manage **Over-The-Air (OTA) Bootloader
firmware updates**, built with **AWS SAM** and defined entirely as **Infrastructure
as Code (IaC)**.

This service is fully decoupled from any main backend: it is deployed on its own via
a single, account-agnostic CloudFormation/SAM template. The same `template.yaml` is
used in the developer account today and delivered to the customer to deploy unchanged
in their own AWS account.

> Status: project skeleton. The API endpoints are wired end to end and return example
> `HTTP 200` payloads. Business logic and additional AWS resources (S3, CloudFront,
> Secrets Manager, signed URLs) are intentionally not implemented yet -- see the
> [Roadmap](#roadmap).

## Table of contents

- [Architecture](#architecture)
- [Project structure](#project-structure)
- [API](#api)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Template parameters](#template-parameters)
- [CI/CD](#cicd)
- [Security notes](#security-notes)
- [Roadmap](#roadmap)

## Architecture

Two REST endpoints are backed by two independent Lambda functions. The code follows a
strict layered architecture (`handlers -> services -> integrations`, with `shared` and
`config` as cross-cutting concerns). Handlers are thin and contain no business logic.

For diagrams, layer responsibilities and the rationale behind every major decision,
see [`docs/architecture.md`](docs/architecture.md) and the ADRs in
[`docs/adr/`](docs/adr).

## Project structure

```text
.
├── .github/workflows/       # CI (validate/build) and Deploy (OIDC, manual) pipelines
├── docs/
│   ├── architecture.md       # Architecture overview and diagrams
│   └── adr/                  # Architecture Decision Records (0001-0005)
├── events/                   # Sample API Gateway events for `sam local invoke`
├── src/
│   ├── handlers/             # Lambda entry points (thin adapters)
│   │   ├── firmware-upload/
│   │   └── firmware-check/
│   ├── services/             # Business/domain logic (placeholder for now)
│   │   └── firmware/
│   ├── integrations/         # AWS SDK adapters (S3/CloudFront/Secrets - future)
│   ├── shared/               # http helpers, structured logger, errors
│   └── config/               # Typed configuration from environment variables
├── tests/unit/               # Vitest unit tests
├── template.yaml             # Infrastructure as Code (SAM/CloudFormation)
├── samconfig.toml            # SAM CLI convenience config (developer account)
├── package.json
├── tsconfig.json
├── eslint.config.mjs
└── .prettierrc.json
```

## API

| Method | Path                | Description                          | Auth (current) |
| ------ | ------------------- | ------------------------------------ | -------------- |
| POST   | `/firmware/upload`  | Upload / register a firmware build   | None (see below) |
| POST   | `/firmware/check`   | Check whether an update is available | None (see below) |

Both currently return `HTTP 200` with an example JSON body. Malformed JSON bodies
return `HTTP 400`.

## Prerequisites

- **Node.js 22.x** (see [`.nvmrc`](.nvmrc); run `nvm use`).
- **npm 10+**.
- **AWS SAM CLI** (`sam --version`). Install with `brew install aws-sam-cli` (macOS)
  or follow the AWS docs.
- **AWS CLI v2** configured with credentials (`aws configure` or SSO) for deployment.
- **Docker** (optional) -- only required for `sam local start-api` / `sam local invoke`
  emulation. It is **not** required to build or deploy.

## Getting started

```bash
# 1. Use the pinned Node version
nvm use            # or: nvm install 22

# 2. Install dependencies
npm ci             # (or `npm install` for a fresh lockfile)

# 3. Quality gate
npm run typecheck
npm run lint
npm test

# 4. Validate and build the infrastructure
npm run validate   # sam validate --lint
npm run build      # sam build
```

## Local development

```bash
# Invoke a single function with a sample event
npm run local:upload
npm run local:check

# Or emulate the full API locally (requires Docker)
npm run local:api
# POST http://127.0.0.1:3000/firmware/check
```

## Deployment

### Developer account (this repository)

```bash
sam build
sam deploy --guided     # first time: creates/updates samconfig.toml
# subsequent deploys:
sam deploy
```

`sam deploy --guided` will ask for the stack name, region and parameter values, and
stores them in [`samconfig.toml`](samconfig.toml).

### Customer account (handover)

The customer deploys the **exact same template**, without editing code:

```bash
npm ci
sam build
sam deploy --guided
```

They provide their own account/region/parameters during the guided deploy (or via
their own `samconfig.toml`). Because the template is fully parameterised and contains
no hard-coded account identifiers, no source changes are required.

After a successful deploy, the API URLs are printed as CloudFormation **Outputs**
(`ApiBaseUrl`, `FirmwareUploadEndpoint`, `FirmwareCheckEndpoint`).

## Template parameters

| Parameter            | Default               | Description                                            |
| -------------------- | --------------------- | ------------------------------------------------------ |
| `ProjectName`        | `apt-repository-service`| Prefix used for resource naming and tags               |
| `Environment`        | `dev`                 | `dev` \| `staging` \| `prod`; also the API stage name  |
| `Owner`              | `apt-platform-team`   | `Owner` tag value (team or email) for governance       |
| `LogLevel`           | `info`                | `debug` \| `info` \| `warn` \| `error`                 |
| `LogRetentionInDays` | `30`                  | CloudWatch Logs retention for the Lambda log groups    |

Override at deploy time, e.g.:

```bash
sam deploy --parameter-overrides "Environment=staging LogLevel=debug"
```

## CI/CD

GitHub Actions structure is included under [`.github/workflows`](.github/workflows):

- **`ci.yml`** (automatic on PRs / non-main pushes): `npm ci`, typecheck, lint, tests,
  then `sam validate --lint` and `sam build`. Runs without AWS credentials.
- **`deploy.yml`** (manual `workflow_dispatch`): builds and deploys using **GitHub
  OIDC** to assume a scoped IAM role -- no long-lived AWS keys are stored. It is
  intentionally not auto-triggered; enable it after provisioning the OIDC provider and
  deploy role (see the header comments in the file and [ADR 0005](docs/adr/0005-security-and-cicd.md)).

## Security notes

> [!WARNING]
> `POST /firmware/upload` is currently unauthenticated (agreed scope for this
> milestone). Do **not** promote this to a non-`dev` environment without adding
> authentication/authorization. See [ADR 0005](docs/adr/0005-security-and-cicd.md).

- IAM: Lambda roles are auto-generated by SAM with least privilege (logging only for
  now). Future AWS access will be granted per function via SAM policy templates.
- Secrets are never committed; `.env*` and key files are git-ignored.

## Roadmap

1. S3 firmware bucket (private, versioned, encrypted).
2. CloudFront + Origin Access Control (OAC).
3. CloudFront signed URLs, Public Keys and Key Groups.
4. Secrets Manager integration with least-privilege IAM.
5. API authentication/authorization, API keys/usage plans and AWS WAF.
6. CloudWatch alarms/dashboards (and AWS Lambda Powertools if needed).

Each item will be delivered as IaC in `template.yaml` and documented with a new ADR.
