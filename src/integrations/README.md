# Integrations layer (AWS adapters)

This directory holds **thin adapters around AWS SDK clients**. Every external/AWS
dependency is isolated behind a small, purpose-built module so the domain
services in [`../services`](../services) stay pure, easy to unit test (adapters
are mocked) and free of AWS SDK details.

## Dependency direction

```
handlers  ->  services  ->  integrations  ->  AWS SDK / AWS APIs
```

Services depend on integration functions, never the other way around.

## Adapters

| Adapter                    | Responsibility                                                 |
| -------------------------- | -------------------------------------------------------------- |
| `s3/repo-storage`          | Presign staging uploads, head/exists, copy, list, session JSON |
| `cloudfront/invalidation`  | Create CloudFront cache invalidations after activation         |
| `secrets/secrets-provider` | Fetch and cache secrets from Secrets Manager (future auth)     |

## Conventions

- One folder per AWS service; one module per responsibility.
- Instantiate AWS SDK v3 clients once per module (reused across warm invocations).
- No business rules here; only I/O and mapping to/from domain types.
- SDK packages are bundled by esbuild. See `docs/adr/0002`.
