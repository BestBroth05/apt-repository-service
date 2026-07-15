# APT repository publishing flow

End-to-end flow for the firmware team to publish a signed APT tree through the
management plane API.

```mermaid
flowchart TD
  FT[Firmware Team]
  UP["POST /repository/upload"]
  PRESIGN[Presigned S3 PUT URLs]
  PUT["PUT files to S3<br/>staging/{publishId}/..."]
  ACT["POST /repository/activate"]
  VALID[Validate all expected files exist]
  COPY["Copy staging → current<br/>(pool/Packages first, Release last)"]
  INV[CloudFront invalidation]
  LIVE[Repository published]

  FT --> UP
  UP --> PRESIGN
  PRESIGN --> PUT
  PUT --> ACT
  ACT --> VALID
  VALID --> COPY
  COPY --> INV
  INV --> LIVE
```

## Notes

- The firmware team generates and GPG-signs the full APT tree **offline**.
- Upload URLs expire after `UploadUrlTtlSeconds` (default 15 minutes).
- Activation is atomic: every file listed in the upload session must exist in staging
  before any copy to `current/` begins.
- Devices consume the live tree via CloudFront (distribution plane), not through this API.

See also: [sequence diagram in architecture.md](../architecture.md#publishing-flow).
