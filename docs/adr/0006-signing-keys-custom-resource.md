# 6. Provision CloudFront signing keys via a CloudFormation custom resource

- Status: Accepted
- Date: 2026-07-07
- Updated: 2026-07-07 (signed cookies, not signed URLs)

## Context

CloudFront **signed cookies** (next milestone) require an **RSA key pair**: the
private key signs cookies, and the public key must be registered with CloudFront
(`AWS::CloudFront::PublicKey` + `AWS::CloudFront::KeyGroup`, referenced by the
distribution's `TrustedKeyGroups`).

The previous design used CloudFront signed **URLs** for device downloads. That flow was
removed; the same key infrastructure is retained for future device access via
signed cookies on `POST /auth/session`.

Hard requirements for this project:

- **100% Infrastructure as Code** -- no resource created by hand in the console.
- The **same `template.yaml` deploys unchanged** to the developer account today and
  to the customer account later, with no manual pre-steps.
- **No secrets in source control**, parameters, or CloudFormation outputs.

Options considered:

1. **Generate keys manually** (e.g. `openssl`), paste the public key into the
   template and store the private key in Secrets Manager by hand.
   Rejected: manual, error-prone, per-account toil, easy to leak the private key.
2. **Pass keys as CloudFormation parameters.**
   Rejected: the private key would live in parameter stores/CI and deploy history.
3. **CloudFront legacy key pairs** (account-level, root-user managed).
   Rejected: deprecated, require the account root user, not IaC-friendly.
4. **A CloudFormation custom resource (Lambda) that generates the pair at deploy
   time.** Chosen.

## Decision

Use a **custom resource** (`Custom::CloudFrontKeyPair`, backed by
`KeyPairGeneratorFunction`) that runs during the deploy:

- Generates an **RSA-2048** key pair with Node's built-in `node:crypto`
  (`generateKeyPairSync`) -- no third-party crypto.
- Writes the **private key (PEM/PKCS8)** to Secrets Manager via `PutSecretValue`.
- Returns the **public key (PEM/SPKI)** as `Data.PublicKeyPem`, which the template
  feeds into `AWS::CloudFront::PublicKey` (`EncodedKey`).

### Lifecycle handling (correctness)

- **Create:** generate, store the private key, return the public key.
- **Update:** read the stored private key and **re-derive** the public key
  (`crypto.createPublicKey`) so `EncodedKey` stays byte-for-byte stable.
- **Delete:** no-op that always reports `SUCCESS`.
- The handler **always sends a response** to the pre-signed CloudFormation
  `ResponseURL` (success or failure).

### Security

- The private key exists **only** in Secrets Manager (encrypted at rest).
- `KeyPairGeneratorFunction` is scoped to `secretsmanager:PutSecretValue` +
  `GetSecretValue` on the **single** secret ARN.
- `/auth/session` (next milestone) will read the private key to emit signed cookies.

## Consequences

- Fully reproducible, hands-off key provisioning in any account.
- Keys are ready for signed cookies without re-provisioning when device auth ships.
- One extra moving part (the custom resource), mitigated by robust lifecycle handling.
