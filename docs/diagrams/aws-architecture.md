# AWS architecture (current milestone)

Management plane (API Gateway + Lambda) and distribution plane (CloudFront + S3 + OAC).

```mermaid
flowchart TB
  subgraph mgmt [Management Plane]
    APIGW[API Gateway REST]
    UPLOAD[RepositoryUpload Lambda]
    ACTIVATE[RepositoryActivate Lambda]
    AUTH[AuthSession Lambda<br/>501 stub]
    APIGW --> UPLOAD
    APIGW --> ACTIVATE
    APIGW --> AUTH
  end

  subgraph storage [S3 Private Bucket]
    STAGING["staging/{publishId}/..."]
    CURRENT["current/...<br/>(live APT tree)"]
  end

  subgraph signing [Signing Infrastructure]
    SM[Secrets Manager<br/>RSA private key]
    PUBKEY[CloudFront PublicKey]
    KEYGROUP[CloudFront KeyGroup]
    KEYGEN[KeyPairGenerator<br/>Custom Resource]
    KEYGEN --> SM
    KEYGEN --> PUBKEY
    PUBKEY --> KEYGROUP
  end

  subgraph cdn [Distribution Plane]
    CF[CloudFront + OAC]
  end

  FT[Firmware Team] -->|x-api-key| APIGW
  UPLOAD -->|presigned PUT| STAGING
  FT -->|direct PUT| STAGING
  ACTIVATE -->|copy + invalidate| CURRENT
  ACTIVATE --> CF
  CF -->|OAC read| CURRENT
  KEYGROUP -.->|TrustedKeyGroups| CF
  DEV[Devices via apt] --> CF
```

## S3 layout

| Prefix                 | Purpose                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `staging/{publishId}/` | In-progress uploads + `.session.json`                       |
| `current/`             | Live APT tree served by CloudFront (`OriginPath: /current`) |

## IAM scope (summary)

| Function           | Key permissions                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------- |
| RepositoryUpload   | `s3:PutObject` on `staging/*`                                                            |
| RepositoryActivate | `s3:GetObject/PutObject` on `staging/*` and `current/*`, `cloudfront:CreateInvalidation` |
| AuthSession        | None (stub)                                                                              |
| KeyPairGenerator   | `secretsmanager:PutSecretValue/GetSecretValue` on signing secret                         |
