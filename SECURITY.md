# Security

## Reporting a vulnerability

If you believe you have found a security issue in this repository, please open a
private GitHub security advisory on the repository (or contact the maintainer
through GitHub) and include:

- A short description of the issue
- Steps to reproduce
- Impact assessment (what an attacker could do)
- Any suggested fix

Please do not open a public issue for exploitable vulnerabilities until a fix is
available or the maintainer confirms disclosure is appropriate.

## Security model (summary)

### Management plane

- `POST /repository/upload` and `POST /repository/activate` require an API Gateway
  API key (`x-api-key`) bound to a usage plan.
- Path validation rejects traversal patterns and unsafe object keys before
  generating presigned URLs.
- Presigned upload URLs are time-limited (`UploadUrlTtlSeconds`).

### Distribution plane

- The S3 bucket blocks public access.
- CloudFront reads the live tree (`current/`) through Origin Access Control (OAC).
- Activation invalidates CloudFront so clients observe the new tree promptly.

### Optional device access

- `POST /auth/session` validates an AWS IoT Core certificate and returns
  CloudFront signed cookies.
- That endpoint is intentionally reachable without an API key so devices can
  authenticate with their certificate identity. Protect it in real deployments
  with network controls and/or AWS WAF rate limiting.
- Signing private keys live in Secrets Manager and are generated at deploy time
  by a CloudFormation custom resource.

### Configuration hygiene

- Never commit real API keys, certificate material, private keys, or account
  identifiers.
- Use `.env.example` as a placeholder reference only.
- Prefer GitHub OIDC for deploy roles instead of long-lived access keys
  (see `docs/adr/0005-security-and-cicd.md`).

## Scope notes

This project is a portfolio/reference implementation. Claims about production
hardening apply only to controls that are actually present in `template.yaml`
and the application code.
