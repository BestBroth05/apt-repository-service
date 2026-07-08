# Future state: device authentication (next milestone)

> **Future State** — not implemented in the current milestone. This diagram
> describes the planned architecture for AWS IoT Core device identity and
> CloudFront Signed Cookies. Do not build integrations against this flow yet.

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

- **Device identity:** fleet provisioning of X.509 certificates during manufacturing.
- **Revocation:** deactivate IoT certificate to block a single device.
- **Temporary access:** `/auth/session` returns signed cookies scoped to `current/*`.
- **Local agent:** lightweight systemd service on Raspberry Pi to renew cookies and
  proxy `apt` traffic.

See [Roadmap](../../README.md#roadmap) and [ADR 0008](../adr/0008-apt-repository-hosting.md).
