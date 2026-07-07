# Integrations layer (AWS adapters)

This directory holds **thin adapters around AWS SDK clients**. It is intentionally
empty for now because the current milestone only provisions API Gateway + Lambda.

## Purpose

Keep every external/AWS dependency isolated behind a small, purpose-built module so
that the domain services in [`../services`](../services) remain pure, easy to unit
test (adapters can be mocked/stubbed) and free of AWS SDK details.

## Dependency direction

```
handlers  ->  services  ->  integrations  ->  AWS SDK / AWS APIs
```

Services depend on integration interfaces, never the other way around.

## Planned adapters (future milestones)

| Adapter                | Responsibility                                              |
| ---------------------- | ----------------------------------------------------------- |
| `s3/firmware-storage`  | Upload/download firmware objects, generate presigned URLs.  |
| `cloudfront/signer`    | Create CloudFront signed URLs/cookies for firmware delivery.|
| `secrets/secrets-provider` | Fetch and cache secrets (e.g. signing keys) from Secrets Manager. |

## Conventions

- One folder per AWS service; one class/module per responsibility.
- Instantiate AWS SDK v3 clients once per module (reused across warm invocations).
- Do not put business rules here; only I/O and mapping to/from domain types.
- The AWS SDK is provided by the Lambda runtime and marked `External` in the esbuild
  build (see `template.yaml`), so it must not be bundled.
