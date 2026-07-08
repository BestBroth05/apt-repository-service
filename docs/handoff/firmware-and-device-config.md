# Firmware and device configuration handoff

> **Español:** [`es/firmware-y-dispositivos.md`](es/firmware-y-dispositivos.md)

What each team **receives**, **provides**, and **stores** after the customer deploys
the stack. Use this as a checklist when onboarding firmware release, manufacturing,
and field devices.

## Roles

| Role | Responsibility |
| ---- | -------------- |
| **Platform / customer DevOps** | Deploy stack, run smoke tests, distribute secrets |
| **Firmware release team** | Build GPG-signed APT tree, publish via API |
| **Manufacturing** | Fleet-provision IoT identity per device, flash device config |
| **Device runtime** | Renew signed cookies, download firmware via `apt` |

---

## What platform delivers after deploy

Complete this table from CloudFormation outputs (see
[`customer-deployment.md`](customer-deployment.md) §3):

| Item | Example output key | Deliver to |
| ---- | ------------------ | ---------- |
| Upload URL | `RepositoryUploadEndpoint` | Firmware |
| Activate URL | `RepositoryActivateEndpoint` | Firmware |
| API key value | derived from `ApiKeyId` | Firmware (secret) |
| Auth session URL | `AuthSessionEndpoint` | Manufacturing / devices |
| CloudFront domain | `DistributionDomainName` | Manufacturing / devices |
| IoT policy name | `DeviceIoTPolicyName` | Manufacturing |
| Fleet provisioning template | `FleetProvisioningTemplateName` | Manufacturing |
| OpenAPI spec | [`docs/openapi/openapi.yaml`](../openapi/openapi.yaml) | Firmware |
| Postman collection | [`postman/`](../../postman/) | Firmware / QA |

**Do not** put the API key on devices. **Do not** commit secrets to git.

---

## Firmware release team

### Receives from platform

- `RepositoryUploadEndpoint` and `RepositoryActivateEndpoint`
- API key (`x-api-key` header)
- Expected S3 key layout under `current/` (see below)
- OpenAPI contract and publishing diagram

### Provides to the service

A complete **GPG-signed Debian APT repository tree**. The service hosts files
as-is; it does not sign packages or build metadata.

Minimum paths for smoke testing:

```text
stable/dists/stable/InRelease
stable/dists/stable/Release
```

Production releases typically also include:

```text
stable/dists/stable/Release.gpg
stable/dists/stable/main/binary-arm64/Packages
stable/dists/stable/main/binary-arm64/Packages.gz
stable/pool/main/.../*.deb
```

### Publish workflow

See [`docs/diagrams/publishing-flow.md`](../diagrams/publishing-flow.md) and
[`docs/testing.md`](../testing.md) §1–5.

```text
POST /repository/upload   (list all file paths)
  → PUT each file to presigned S3 URL (exact Content-Type from response)
POST /repository/activate (publishId from upload)
  → files copied to current/ + CloudFront invalidation
```

### CI integration (typical)

1. Build and sign APT tree offline.
2. Call `/repository/upload` with the manifest of relative paths.
3. Upload each artifact to S3 with returned presigned URLs.
4. Call `/repository/activate` with `publishId`.
5. Fail the pipeline if activate returns non-200.

---

## Manufacturing

### Receives from platform

| Item | Purpose |
| ---- | ------- |
| `FleetProvisioningTemplateName` | Register each device Thing + certificate + policy |
| `DeviceIoTPolicyName` | Verify policy attachment (reference only — template attaches it) |
| `AuthSessionEndpoint` | Validate device can obtain cookies (optional bench test) |
| `DistributionDomainName` | Device agent / apt source configuration |

### Per-device provisioning (fleet template)

The stack creates an IoT fleet provisioning template named
`{ProjectName}-{Environment}-fp` (output: `FleetProvisioningTemplateName`).

Template parameters:

| Parameter | Description |
| --------- | ----------- |
| `SerialNumber` | Unique per device (used in Thing name `device-{SerialNumber}`) |

Resources created per provisioned device:

- IoT **Thing** (`device-{SerialNumber}`)
- X.509 **certificate** (ACTIVE)
- Attachment of **device policy** (`{ProjectName}-{Environment}-device-policy`)

Use AWS IoT fleet provisioning (claim certificate + `RegisterThing`) on your
manufacturing line. Exact line tooling is customer-specific; refer to
[AWS IoT fleet provisioning documentation](https://docs.aws.amazon.com/iot/latest/developerguide/provision-wo-cert.html).

### Records to capture per device

Store in your MES / device registry (minimum for this service):

| Field | Source | Example |
| ----- | ------ | ------- |
| `serialNumber` | Manufacturing input | `SN-2026-001234` |
| `certificateId` | IoT `RegisterThing` response | 64-char hex |
| `thingName` | Template | `device-SN-2026-001234` |

The **certificate PEM and private key** may also be stored on the device for
future mTLS; today's `/auth/session` flow uses **`certificateId` only**.

### Bench test (optional)

Before shipping, on a test device:

1. Set `IOT_CERTIFICATE_ID` in device config.
2. `POST /auth/session` → 200 with cookies.
3. Download a test file from CloudFront with cookies.

See [`docs/testing.md`](../testing.md) §6–7.

---

## Device configuration (flash / image)

Install the reference agent from [`examples/device-agent/`](../../examples/device-agent/)
or integrate equivalent logic in your OS image.

### Required environment variables

File: `/etc/apt-repo-proxy/env` (see [`config.example.env`](../../examples/device-agent/config.example.env))

| Variable | Source | Example |
| -------- | ------ | ------- |
| `AUTH_SESSION_URL` | Stack output `AuthSessionEndpoint` | `https://{api}.execute-api.{region}.amazonaws.com/prod/auth/session` |
| `IOT_CERTIFICATE_ID` | Manufacturing registry | 64-char hex from fleet provisioning |
| `CLOUDFRONT_DOMAIN` | Stack output `DistributionDomainName` | `d111111abcdef8.cloudfront.net` |
| `COOKIE_FILE` | Local path | `/etc/apt-repo-proxy/cookies.env` |
| `PROXY_LISTEN_HOST` | Local | `127.0.0.1` |
| `PROXY_LISTEN_PORT` | Local | `8888` |

### APT configuration

`/etc/apt/apt.conf.d/99-repo-proxy`:

```text
Acquire::http::Proxy "http://127.0.0.1:8888";
Acquire::https::Proxy "http://127.0.0.1:8888";
```

Repository source (via local proxy):

```text
deb [trusted=yes] http://127.0.0.1:8888/stable stable main
```

The proxy forwards to `https://{CLOUDFRONT_DOMAIN}/...` with signed cookies.

### Systemd services

```bash
sudo systemctl enable --now apt-repo-proxy-renew.timer
sudo systemctl enable --now apt-repo-proxy.service
```

Cookie renewal runs every 45 minutes (default cookie TTL: 1 hour).

---

## Revocation

To block **new** sessions for a lost or decommissioned device:

```bash
aws iot update-certificate --certificate-id "<certificateId>" --new-status INACTIVE
```

- Subsequent `POST /auth/session` → **403 Forbidden**
- Cookies already issued remain valid until expiry (~`SessionCookieTtlSeconds`)

See [`docs/testing.md`](../testing.md) §8 and ADR
[0009](../adr/0009-device-authentication.md).

---

## Handoff checklist

### Platform → firmware

- [ ] Upload and activate endpoint URLs
- [ ] API key (via secure channel)
- [ ] OpenAPI + Postman collection
- [ ] Confirmed smoke test in target environment

### Platform → manufacturing

- [ ] `FleetProvisioningTemplateName`
- [ ] `DeviceIoTPolicyName`
- [ ] `AuthSessionEndpoint`
- [ ] `DistributionDomainName`
- [ ] Reference agent package path (`examples/device-agent/`)

### Manufacturing → device image

- [ ] `IOT_CERTIFICATE_ID` per unit
- [ ] `AUTH_SESSION_URL` for target environment
- [ ] `CLOUDFRONT_DOMAIN`
- [ ] systemd units + apt proxy config

### Firmware → AWS (ongoing)

- [ ] Signed APT tree published via upload + activate
- [ ] No device-side API key

---

## Related documentation

| Document | Topic |
| -------- | ----- |
| [`customer-deployment.md`](customer-deployment.md) | Deploy in customer account |
| [`docs/testing.md`](../testing.md) | Manual smoke tests |
| [`docs/diagrams/publishing-flow.md`](../diagrams/publishing-flow.md) | Publish sequence |
| [`docs/diagrams/device-auth-flow.md`](../diagrams/device-auth-flow.md) | Device auth sequence |
| [`docs/adr/0009-device-authentication.md`](../adr/0009-device-authentication.md) | Auth design decisions |
