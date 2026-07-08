# 8. APT repository hosting and management plane

- Status: Accepted
- Date: 2026-07-07

## Context

The firmware team distributes updates as a standard **Debian APT repository**
(Release, InRelease, Packages, `.deb` pool, GPG signatures). Devices consume
updates with `apt`, not a custom client-side updater.

The initial manifest-driven update-check design was removed. The service must:

1. **Host** the signed APT tree on private S3, delivered through CloudFront + OAC.
2. **Publish** new repository versions via a management API (presigned staging
   uploads + atomic activation).
3. **Defer** device authentication to a follow-up milestone (CloudFront signed
   cookies + AWS IoT Core device identity). **Implemented** — see ADR 0009.

## Decision

### Two planes

- **Management plane** (API Gateway + Lambda): `POST /repository/upload` and
  `POST /repository/activate`, protected by **API Key + Usage Plan**. The firmware
  team uploads to `staging/{publishId}/...` and activates when complete.
- **Distribution plane** (CloudFront + S3 + OAC): serves `current/...` to devices.
  The API never serves binaries or APT metadata.

### S3 layout

- `staging/{publishId}/...` — in-progress uploads; lifecycle expires after 7 days.
- `staging/{publishId}/.session.json` — expected file list for validation.
- `current/...` — live APT tree (CloudFront `OriginPath: /current`).

### Activation semantics

On `POST /repository/activate`:

1. Read `.session.json`.
2. HEAD each expected file in staging.
3. Copy to `current/` in order: pool/Packages first, Release/InRelease last.
4. Invalidate CloudFront (`/*` for simplicity in this milestone).

### Removed (previous design)

- Legacy upload/check endpoints and manifest builder Lambda
- S3 event notifications for automatic manifest generation
- SemVer comparison, per-model manifest files, signed download URLs

## Consequences

- Clean separation: firmware team owns signing; this service owns hosting and publish.
- `/auth/session` validates IoT certificates and issues signed cookies (ADR 0009).
- CloudFront signing keys (ADR 0006) are retained for future signed cookies.
- ADR 0007 (manifest events) is superseded.
