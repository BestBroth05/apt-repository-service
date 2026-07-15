# 9. Device authentication with IoT Core and CloudFront signed cookies

- Status: Accepted
- Date: 2026-07-08

## Context

Devices must download firmware from a private APT repository served through
CloudFront. The distribution requires signed cookies (`TrustedKeyGroups`). Each
device needs a **permanent identity** provisioned at manufacturing and a way to
obtain **short-lived access** without shared passwords.

Requirements:

- Individual device identity and revocation without reflashing the fleet
- Reuse existing CloudFront signing infrastructure (ADR 0006)
- Minimal new AWS components (no DynamoDB registry)
- Lightweight agent on Raspberry Pi (cookie renewal + local proxy)

## Decision

### Device identity — AWS IoT Core

- **Fleet provisioning template** (`FleetProvisioningTemplate`) creates at
  manufacturing: Thing + certificate + policy attachment.
- **IoT policy** (`DeviceIoTPolicy`) grants minimal `iot:Connect` (extensible later).
- **Revocation:** `aws iot update-certificate --new-status INACTIVE`. No separate
  registry — certificate status is the source of truth.

### Session endpoint — `POST /auth/session`

Request:

```json
{ "certificateId": "<64-char IoT certificate ID>" }
```

Flow:

1. Lambda calls `iot:DescribeCertificate` — must be `ACTIVE`.
2. Lambda calls `iot:ListAttachedPolicies` — must include `DeviceIoTPolicy`.
3. Lambda reads signing private key from Secrets Manager.
4. Lambda returns CloudFront signed cookies scoped to `https://{distribution}/*`.

Response:

```json
{
  "cookies": {
    "CloudFront-Policy": "...",
    "CloudFront-Signature": "...",
    "CloudFront-Key-Pair-Id": "..."
  },
  "expiresAt": "2026-07-08T12:00:00.000Z"
}
```

TTL controlled by `SessionCookieTtlSeconds` (default 3600).

### Device agent

A minimal systemd stack on the Raspberry Pi (`examples/device-agent/`):

- `renew-session.sh` — calls `/auth/session`, writes cookies to a file
- `apt-repo-proxy.py` — local HTTP proxy forwarding to CloudFront with cookies
- Timer renews cookies every 45 minutes (before 1-hour default expiry)

apt is configured to use `http://127.0.0.1:8888` as its HTTP proxy.

### Security notes

- `certificateId` alone is not cryptographically strong proof of possession; it is
  acceptable when combined with manufacturing-controlled storage on the device and
  network-level constraints. A future ADR may add challenge-response or mTLS.
- `/auth/session` is public (no API key) — rate limiting via WAF is recommended for
  production (ADR 0003).

## Consequences

- Revocation is immediate for new sessions; existing cookies expire naturally.
- No DynamoDB or custom device registry.
- Manufacturing must run fleet provisioning and store `certificateId` on each device.
- OpenAPI and smoke tests updated for 200/403 paths.
