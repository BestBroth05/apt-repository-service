# Publishing flow

How an immutable APT tree moves from offline signing to the live CloudFront
channel.

## Overview

```mermaid
flowchart TD
  Publisher[Publisher]
  Upload["POST /repository/upload"]
  Staging["S3 staging/{publishId}/"]
  PutFiles[Presigned PUT of each file]
  Activate["POST /repository/activate"]
  Validate[Validate session files exist]
  Current["S3 current/"]
  Active[".active-publish.json"]
  Invalidate[CloudFront invalidation]
  Devices[Devices via apt / CloudFront]

  Publisher --> Upload
  Upload --> Staging
  Staging --> PutFiles
  PutFiles --> Activate
  Activate --> Validate
  Validate --> Current
  Validate --> Active
  Current --> Invalidate
  Invalidate --> Devices
```

## Steps

1. **Build offline**  
   The publisher generates the Debian APT tree (Release, InRelease, Packages,
   `.deb` pool, GPG signatures). This service does not sign packages.

2. **Create a publish session**  
   `POST /repository/upload` with the list of relative paths. The API returns a
   `publishId` and time-limited presigned PUT URLs under
   `staging/{publishId}/...`, plus a `.session.json` manifest.

3. **Upload objects**  
   The client PUTs each file directly to S3 using the exact `Content-Type` from
   `requiredHeaders`.

4. **Activate**  
   `POST /repository/activate` with the `publishId`. The service:
   - confirms every expected file exists in staging
   - copies the tree to `current/` (pool/index files before Release/InRelease)
   - writes the active publish marker
   - creates a CloudFront invalidation

5. **Consume**  
   Devices read the live tree through CloudFront (optional signed cookies via
   `POST /auth/session`). Downloads do not go through the management API.

## Storage layout

| Prefix | Purpose |
| ------ | ------- |
| `staging/{publishId}/` | In-progress upload for one publish |
| `current/` | Live APT tree (CloudFront `OriginPath`) |
| `.session.json` | Expected file list for activation |
| `.active-publish.json` | Marker for the currently live publish |

## Failure and safety notes

- Activation fails closed if any listed file is missing.
- Presigned URLs expire after `UploadUrlTtlSeconds` (default 900).
- Incomplete staging prefixes can be expired by the bucket lifecycle rule.
- `/auth/session` is optional; the publish path works without device auth.

## Related docs

- Sequence diagram: [`architecture.md`](architecture.md#publishing-flow)
- Compact Mermaid chart: [`diagrams/publishing-flow.md`](diagrams/publishing-flow.md)
- Manual smoke procedure: [`testing.md`](testing.md)
