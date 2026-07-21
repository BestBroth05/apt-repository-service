# Contributing

Thanks for taking an interest in APT Repository Service. This document covers the
minimum workflow for local changes.

## Prerequisites

- Node.js 22.x (`nvm use`)
- npm 10+
- AWS SAM CLI (for template validation and builds)
- Docker (optional; only for `sam local`)

## Setup

```bash
nvm use
npm ci
```

## Validation before opening a PR

Run the same checks CI runs:

```bash
npm run typecheck
npm run lint
npm test
npm run openapi:lint
npm run validate
npm run build
```

When you change the API contract, edit `docs/openapi/openapi.yaml` and regenerate
the embedded Swagger source:

```bash
npm run openapi:embed
```

Keep request/response shapes, status codes, and examples aligned with the
implementation under `src/`.

## Project conventions

- Handlers stay thin: parse input, call a service, return an HTTP response.
- Services own business rules; they must not read `process.env` directly.
- AWS SDK usage belongs in `src/integrations/`.
- Prefer structured `AppError` subclasses over ad-hoc status codes.
- Examples and docs use fictional data only (`demo-package`, `example` API IDs,
  placeholder ARNs).

## Commit messages

Use Conventional Commits, for example:

- `feat:` new capability
- `fix:` bug fix
- `refactor:` internal change without behavior change
- `docs:` documentation only
- `test:` tests only
- `ci:` workflow / tooling
- `chore:` maintenance

## Pull requests

- Keep PRs focused on one concern when practical.
- Describe what changed and how you validated it.
- Do not include secrets, real account IDs, or production URLs.
