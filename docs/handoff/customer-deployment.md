# Customer deployment runbook

> **Español:** [`es/despliegue-cliente.md`](es/despliegue-cliente.md)

Deploy the APT Repository Service in **your own AWS account** using the same
`template.yaml` delivered with this repository. No manual AWS console steps are
required beyond running SAM.

## Prerequisites

| Requirement | Notes |
| ----------- | ----- |
| AWS account | Dedicated account or sandbox with permission to create IAM roles, Lambda, API Gateway, S3, CloudFront, IoT, Secrets Manager |
| AWS CLI v2 | Configured with credentials: `aws sts get-caller-identity` |
| AWS SAM CLI | `sam --version` ≥ 1.x |
| Node.js 22.x | `nvm use` (see [`.nvmrc`](../../.nvmrc)) |
| npm 10+ | For build-time dependencies only (not runtime on AWS) |

Recommended IAM for the deployer: permissions to run CloudFormation/SAM, create IAM
roles/policies, and pass roles to Lambda and IoT. SAM typically needs
`CAPABILITY_IAM` and `CAPABILITY_NAMED_IAM`.

## 1. Clone and verify locally

```bash
git clone <repository-url>
cd bootloader-ota-infrastructure

nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run validate
npm run build
```

All commands should pass before deploying to your account.

## 2. First deploy (`sam deploy --guided`)

```bash
sam build
sam deploy --guided
```

Suggested answers during the guided prompt:

| Prompt | Recommended value |
| ------ | ----------------- |
| Stack name | `{ProjectName}-{Environment}` e.g. `ota-firmware-service-prod` |
| AWS Region | Your target region (e.g. `us-east-1`) |
| Parameter `ProjectName` | Keep default or your org prefix (lowercase, hyphens) |
| Parameter `Environment` | `dev`, `staging`, or `prod` |
| Parameter `Owner` | Your team tag |
| Confirm changes before deploy | `y` (first time) |
| Allow SAM CLI IAM role creation | `y` |
| **Capabilities** | **`CAPABILITY_IAM CAPABILITY_NAMED_IAM`** (required for IoT fleet role) |
| Save arguments to `samconfig.toml` | `y` |

Subsequent deploys:

```bash
sam build && sam deploy
```

> **Note:** The bundled [`samconfig.toml`](../../samconfig.toml) is a **developer
> convenience**. Generate your own with `--guided` or edit parameters for your
> account — do not rely on developer account IDs or stack names.

## 3. Capture stack outputs

```bash
STACK=<your-stack-name>
aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs' --output table
```

Save these outputs — they are required for firmware, manufacturing, and devices:

| Output | Used by |
| ------ | ------- |
| `ApiBaseUrl` | Reference |
| `RepositoryUploadEndpoint` | Firmware team (publish) |
| `RepositoryActivateEndpoint` | Firmware team (publish) |
| `AuthSessionEndpoint` | Devices / manufacturing validation |
| `ApiKeyId` | Firmware team — **retrieve secret value separately** (below) |
| `RepositoryBucketName` | Ops / debugging |
| `DistributionDomainName` | Devices (APT via CloudFront) |
| `DistributionId` | Ops / invalidation debugging |
| `DeviceIoTPolicyName` | Manufacturing (fleet provisioning) |
| `FleetProvisioningTemplateName` | Manufacturing (fleet provisioning) |
| `SigningPublicKeyId` | Ops (CloudFront signed cookies) |

### Retrieve the API key **value** (secret)

The stack output `ApiKeyId` is **not** the key itself:

```bash
API_KEY_ID=<ApiKeyId from stack output>
aws apigateway get-api-key --api-key "$API_KEY_ID" --include-value \
  --query 'value' --output text
```

Store the value in your secrets manager and share it **only** with the firmware
release team. Devices never receive this key.

## 4. Post-deploy smoke test

Follow [`docs/testing.md`](../testing.md) end-to-end, or import
[`postman/`](../../postman/) and run the collection against your environment.

Minimum checklist:

- [ ] `POST /repository/upload` → 200 (with API key)
- [ ] PUT files to presigned URLs → 200
- [ ] `POST /repository/activate` → 200
- [ ] Create test IoT cert + `POST /auth/session` → 200 with cookies
- [ ] CloudFront download with cookies → 200
- [ ] Revoke cert → `/auth/session` → 403

## 5. Hand off to internal teams

After a successful smoke test, deliver configuration using
[`firmware-and-device-config.md`](firmware-and-device-config.md):

| Team | What they receive |
| ---- | ----------------- |
| Firmware release | API key, upload/activate URLs, OpenAPI, APT layout |
| Manufacturing | Fleet provisioning template name, IoT policy name |
| Device integration | Auth session URL, CloudFront domain, agent example |

## 6. Optional — CI/CD with GitHub Actions

The repo includes [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml)
(manual `workflow_dispatch`). To enable it in your organisation:

1. Create a GitHub OIDC identity provider in your AWS account.
2. Create an IAM deploy role trusting your repository.
3. Set repository secret `AWS_DEPLOY_ROLE_ARN` and variable `AWS_REGION`.

See [ADR 0005](../adr/0005-security-and-cicd.md) for rationale.

## 7. Updating the stack

```bash
git pull
npm ci
npm test
sam build
sam deploy
```

CloudFormation performs a rolling update. The signing key custom resource **reuses**
the existing private key on update — existing signed cookies remain valid.

## Troubleshooting

| Issue | Action |
| ----- | ------ |
| Deploy requires `CAPABILITY_NAMED_IAM` | Add both IAM capabilities (see §2) |
| `403` on `/repository/*` | Verify API key header and usage plan |
| Fleet template create failed | Ensure IoT provisioning template name ≤ 36 chars (handled in template) |
| CloudFront 403 for devices | See [`docs/testing.md`](../testing.md) troubleshooting |

For architecture context see [`docs/architecture.md`](../architecture.md) and
ADRs in [`docs/adr/`](../adr/).
