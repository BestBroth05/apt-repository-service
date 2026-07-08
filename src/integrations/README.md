# Integrations layer (AWS adapters)

Thin adapters around AWS SDK clients. Services depend on integrations; never the reverse.

| Adapter                    | Responsibility                                              |
| -------------------------- | ----------------------------------------------------------- |
| `s3/repo-storage`          | Presign staging uploads, head/exists, copy, session JSON    |
| `cloudfront/invalidation`  | Create CloudFront cache invalidations after activation      |
| `cloudfront/cookie-signer` | Generate CloudFront signed cookies for device access        |
| `iot/device-identity`      | Validate IoT device certificates (active + policy attached) |
| `secrets/secrets-provider` | Fetch and cache secrets from Secrets Manager                |
