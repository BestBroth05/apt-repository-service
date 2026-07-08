# Manual smoke tests

Step-by-step procedure to validate a deployment end-to-end. These are **manual**
checks — no automated test suite is required for this milestone.

For **first-time deployment in a customer account**, start with
[`docs/handoff/customer-deployment.md`](handoff/customer-deployment.md) (English) or
[`docs/handoff/es/despliegue-cliente.md`](handoff/es/despliegue-cliente.md) (español).
For team onboarding (firmware, manufacturing, device flash), see
[`docs/handoff/firmware-and-device-config.md`](handoff/firmware-and-device-config.md) or
[`docs/handoff/es/firmware-y-dispositivos.md`](handoff/es/firmware-y-dispositivos.md).

## Postman (GUI alternative)

A ready-made collection and environment live in [`postman/`](../postman/):

| File | Import into Postman |
| ---- | ------------------- |
| [`postman/apt-repository-service.postman_collection.json`](../postman/apt-repository-service.postman_collection.json) | Requests, scripts, collection description |
| [`postman/ota-dev.postman_environment.json`](../postman/ota-dev.postman_environment.json) | Variables for the `dev` stack |

1. Import both files and select the **OTA dev** environment.
2. Set `api_key` and `certificate_id` (see Prerequisites below).
3. Run requests in order: **Publish repository** → **Device access** → **Revocation**.

The collection includes a short **description** visible in Postman (Overview). The
sections below are the full reference (curl + CLI + troubleshooting).

---

- Stack deployed successfully (`sam deploy`).
- AWS CLI configured with credentials for the target account.
- `curl` available locally.
- Stack outputs handy: `ApiBaseUrl`, `ApiKeyId`, `RepositoryBucketName`,
  `DistributionId`, `DistributionDomainName`.

Retrieve stack outputs:

```bash
STACK=apt-repository-service-dev
aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs' --output table
```

Retrieve the API key value:

```bash
API_KEY_ID=<ApiKeyId from stack output>
API_KEY=$(aws apigateway get-api-key --api-key "$API_KEY_ID" --include-value \
  --query 'value' --output text)
```

Set convenience variables:

```bash
BASE_URL=<ApiBaseUrl from stack output>
BUCKET=<RepositoryBucketName from stack output>
DIST_ID=<DistributionId from stack output>
CF_DOMAIN=<DistributionDomainName from stack output>
```

> **Tip:** Use `--http1.1` with `curl` if you encounter intermittent
> `Missing Authentication Token` responses over HTTP/2.

---

## 1. Create an upload session

```bash
curl -s --http1.1 -X POST "$BASE_URL/repository/upload" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d '{
    "files": [
      { "path": "stable/dists/stable/InRelease" },
      { "path": "stable/dists/stable/Release" }
    ]
  }' | jq .
```

**Expected:** HTTP `200` with `publishId`, `expiresInSeconds`, and a presigned
`uploadUrl` per file.

Save the response and extract values:

```bash
PUBLISH_ID=$(jq -r '.publishId' upload-response.json)
INRELEASE_URL=$(jq -r '.files[0].uploadUrl' upload-response.json)
RELEASE_URL=$(jq -r '.files[1].uploadUrl' upload-response.json)
```

---

## 2. Upload files via presigned URLs

Upload each file with the exact `Content-Type` from `requiredHeaders`:

```bash
curl -s -w "\nHTTP %{http_code}\n" --http1.1 -X PUT "$INRELEASE_URL" \
  -H "Content-Type: text/plain" \
  --data-binary $'Acquire: stable\n'

curl -s -w "\nHTTP %{http_code}\n" --http1.1 -X PUT "$RELEASE_URL" \
  -H "Content-Type: text/plain" \
  --data-binary $'Origin: Acme Devices\nLabel: stable\n'
```

**Expected:** HTTP `200` for each PUT.

Verify objects exist in staging:

```bash
aws s3 ls "s3://$BUCKET/staging/$PUBLISH_ID/stable/dists/stable/"
```

---

## 3. Activate the repository

```bash
curl -s --http1.1 -X POST "$BASE_URL/repository/activate" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d "{\"publishId\": \"$PUBLISH_ID\"}" | jq .
```

**Expected:** HTTP `200` with `filesPublished` and `invalidationId`.

---

## 4. Verify objects in `current/`

```bash
aws s3 ls "s3://$BUCKET/current/stable/dists/stable/"
```

**Expected:** `InRelease` and `Release` objects present under `current/`.

Optional — inspect object content:

```bash
aws s3 cp "s3://$BUCKET/current/stable/dists/stable/Release" -
```

---

## 5. Verify CloudFront invalidation

```bash
INVALIDATION_ID=<invalidationId from activate response>
aws cloudfront get-invalidation \
  --distribution-id "$DIST_ID" \
  --id "$INVALIDATION_ID"
```

**Expected:** Invalidation status `Completed` (may take 1–3 minutes).

---

## 6. Device authentication — obtain signed cookies

Create a test IoT certificate (skip if already provisioned):

```bash
POLICY_NAME=<DeviceIoTPolicyName from stack output>

aws iot create-keys-and-certificate --set-as-active --output json > /tmp/iot-cert.json
CERT_ID=$(python3 -c "import json; print(json.load(open('/tmp/iot-cert.json'))['certificateId'])")
CERT_ARN=$(python3 -c "import json; print(json.load(open('/tmp/iot-cert.json'))['certificateArn'])")

aws iot attach-policy --policy-name "$POLICY_NAME" --target "$CERT_ARN"
echo "Certificate ID: $CERT_ID"
```

> **Note:** Do not pipe `create-keys-and-certificate` directly to `jq` — the PEM
> private key in the JSON response breaks `jq` parsing. Save to a file or use
> `--query certificateId --output text` if you only need the ID.

Request a session:

```bash
curl -s --http1.1 -X POST "$BASE_URL/auth/session" \
  -H "Content-Type: application/json" \
  -d "{\"certificateId\": \"$CERT_ID\"}" | tee session.json | jq .
```

**Expected:** HTTP `200` with `cookies` (CloudFront-Policy, CloudFront-Signature,
CloudFront-Key-Pair-Id) and `expiresAt`.

Build a Cookie header for curl:

```bash
COOKIE_HEADER=$(jq -r '.cookies | to_entries | map("\(.key)=\(.value)") | join("; ")' session.json)
```

---

## 7. Verify download from CloudFront with signed cookies

After publishing a repository (steps 1–5), download via CloudFront:

```bash
curl -s -w "\nHTTP %{http_code}\n" --http1.1 \
  -H "Cookie: $COOKIE_HEADER" \
  "https://$CF_DOMAIN/stable/dists/stable/Release"
```

**Expected:** HTTP `200` with the Release file content.

Without cookies, the same URL should return **403**:

```bash
curl -s -w "\nHTTP %{http_code}\n" --http1.1 \
  "https://$CF_DOMAIN/stable/dists/stable/Release"
```

---

## 8. Verify certificate revocation

Revoke the test device:

```bash
aws iot update-certificate --certificate-id "$CERT_ID" --new-status INACTIVE
```

Request a new session:

```bash
curl -s -w "\nHTTP %{http_code}\n" --http1.1 -X POST "$BASE_URL/auth/session" \
  -H "Content-Type: application/json" \
  -d "{\"certificateId\": \"$CERT_ID\"}"
```

**Expected:** HTTP `403` with `error.code: FORBIDDEN`.

> **Note:** Cookies issued **before** revocation remain valid until they expire
> (~`SessionCookieTtlSeconds`, default 1 hour). Revocation blocks **new** sessions only.

Reactivate for further testing:

```bash
aws iot update-certificate --certificate-id "$CERT_ID" --new-status ACTIVE
```

---

## Troubleshooting

| Symptom                            | Likely cause                                       |
| ---------------------------------- | -------------------------------------------------- |
| `403 Forbidden` on `/repository/*` | Missing or invalid `x-api-key` header              |
| `400` missing files on activate    | Not all files uploaded to staging before activate  |
| `404` on activate                  | Invalid or expired `publishId`                     |
| S3 PUT `403`                       | Wrong `Content-Type` header on presigned PUT       |
| `403` on `/auth/session`           | Certificate inactive/revoked or missing IoT policy |
| `404` on `/auth/session`           | Unknown `certificateId`                            |
| CloudFront `403` MissingKey on download | Missing `Cookie` header (Postman: add manually or use `cf_cookie_header`) |
| CloudFront `403` AccessDenied           | Expired or invalid signed cookies — re-run `/auth/session`                |
