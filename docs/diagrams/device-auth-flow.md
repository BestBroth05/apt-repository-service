# Device authentication flow (current)

Device identity via AWS IoT Core and temporary CloudFront signed cookies.

```mermaid
flowchart TD
  DEV[Device / Raspberry Pi]
  AGENT[Device Agent<br/>renew-session + proxy]
  IOT[AWS IoT Core<br/>X.509 certificate]
  SESSION["POST /auth/session"]
  COOKIES[CloudFront Signed Cookies]
  CF[CloudFront + OAC]
  REPO[APT Repository<br/>S3 current/]

  DEV --> AGENT
  AGENT -->|certificateId| SESSION
  SESSION -->|DescribeCertificate| IOT
  SESSION --> COOKIES
  AGENT -->|apt via proxy + cookies| CF
  CF --> REPO
```

## Revocation

```bash
aws iot update-certificate --certificate-id "$CERT_ID" --new-status INACTIVE
```

See [ADR 0009](../adr/0009-device-authentication.md) and
[`examples/device-agent/`](../../examples/device-agent/).

## Historical

The previous "future state" diagram before implementation is preserved in git
history. See [`future-device-auth.md`](future-device-auth.md) for the original
planning diagram (marked superseded).
