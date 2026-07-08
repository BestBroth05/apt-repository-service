# 5. Security posture and CI/CD authentication

- Status: Accepted
- Date: 2026-07-07
- Updated: 2026-07-07 (APT repository pivot)

## Context

Two decisions are captured here: API authorization for the management plane and
how CI/CD authenticates to AWS.

## Decision

### Repository endpoints use API Key + Usage Plan

`POST /repository/upload` and `POST /repository/activate` require an API key
(`x-api-key` header) bound to an API Gateway usage plan (created automatically by
SAM with `CreateUsagePlan: PER_API`). This protects high-impact publish operations
without introducing a custom authorizer in this milestone.

`POST /auth/session` validates AWS IoT Core device certificates and returns
CloudFront signed cookies. It is intentionally **unauthenticated at the API
Gateway layer** (devices present their IoT `certificateId`). Consider AWS WAF
rate limiting for production (see ADR 0009).

### CI/CD uses GitHub OIDC (no long-lived keys)

Deployments authenticate to AWS using **GitHub OIDC federation** assuming a scoped
IAM role, instead of storing `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` in
GitHub. The `deploy.yml` workflow is manual (`workflow_dispatch`) until the OIDC
provider and deploy role are provisioned.

### Least privilege

Each Lambda execution role receives only scoped inline IAM statements pinned to
specific ARNs and S3 prefixes (e.g. upload -> `s3:PutObject` on `staging/*`;
activate -> read/write `staging/*` and `current/*` + `cloudfront:CreateInvalidation`
on one distribution). No wildcard admin policies.

## Consequences

- Publish endpoints are protected by API key from day one in non-dev environments.
- Device authentication is explicitly deferred with a documented stub endpoint.
- No static cloud credentials live in the CI system.
- Adding IoT-based device auth later is a localized change (template + `/auth/session`
  implementation).
