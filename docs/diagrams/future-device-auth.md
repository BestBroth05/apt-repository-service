# Future state: device authentication

> **Superseded** — implemented in [device-auth-flow.md](device-auth-flow.md) and
> [ADR 0009](../adr/0009-device-authentication.md). This file is kept for historical
> reference.

```mermaid
flowchart TD
  DEV[Device]
  IOT[AWS IoT Core<br/>X.509 identity]
  SESSION["POST /auth/session"]
  COOKIES[CloudFront Signed Cookies<br/>short-lived]
  CF[CloudFront + OAC]
  REPO[APT Repository<br/>S3 current/]

  DEV -->|permanent cert| IOT
  DEV -->|exchange identity| SESSION
  IOT -.->|validate device| SESSION
  SESSION --> COOKIES
  DEV -->|apt with cookies| CF
  COOKIES -.->|authorize| CF
  CF --> REPO
```

## Planned capabilities

- **Device identity:** fleet provisioning of X.509 certificates during device onboarding.
- **Revocation:** deactivate IoT certificate to block a single device.
- **Temporary access:** `/auth/session` returns signed cookies scoped to `current/*`.
- **Local agent:** lightweight systemd service on Raspberry Pi to renew cookies and
  proxy `apt` traffic.

See [Roadmap](../../README.md#roadmap) and [ADR 0008](../adr/0008-apt-repository-hosting.md).
