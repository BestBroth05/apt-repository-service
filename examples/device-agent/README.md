# Device agent (Raspberry Pi)

Lightweight systemd services that:

1. **Renew** CloudFront signed cookies via `POST /auth/session`
2. **Proxy** local `apt` traffic to CloudFront with those cookies

## Prerequisites

- Python 3.9+ and `jq` on the device
- IoT device certificate provisioned at manufacturing (see [Provisioning](#provisioning))
- `IOT_CERTIFICATE_ID` stored on the device (from fleet provisioning)

## Install

```bash
sudo mkdir -p /etc/apt-repo-proxy
sudo cp config.example.env /etc/apt-repo-proxy/env
sudo $EDITOR /etc/apt-repo-proxy/env   # fill in stack outputs

sudo install -m 755 apt-repo-proxy.py /usr/local/bin/apt-repo-proxy.py
sudo install -m 755 renew-session.sh /usr/local/bin/renew-session.sh

sudo cp systemd/*.service systemd/*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now apt-repo-proxy-renew.timer
sudo systemctl enable --now apt-repo-proxy.service
```

## Configure apt to use the proxy

Create `/etc/apt/apt.conf.d/99-repo-proxy`:

```
Acquire::http::Proxy "http://127.0.0.1:8888";
Acquire::https::Proxy "http://127.0.0.1:8888";
```

Add the repository source pointing at CloudFront paths (via proxy), e.g.:

```
deb [trusted=yes] http://127.0.0.1:8888/stable stable main
```

The proxy forwards to `CLOUDFRONT_DOMAIN` with signed cookies attached.

## Provisioning

During manufacturing, use AWS IoT fleet provisioning with the stack's
`FleetProvisioningTemplateName` output. Full handoff checklist (English):
[`docs/handoff/firmware-and-device-config.md`](../docs/handoff/firmware-and-device-config.md).
Spanish: [`docs/handoff/es/firmware-y-dispositivos.md`](../docs/handoff/es/firmware-y-dispositivos.md).

The template creates:

- An IoT **Thing** (`device-{SerialNumber}`)
- An X.509 **certificate** (ACTIVE)
- Attachment of the **device policy**

Store the certificate ID on the device as `IOT_CERTIFICATE_ID` in
`/etc/apt-repo-proxy/env`.

### Dev / smoke test certificate

```bash
POLICY_NAME=<DeviceIoTPolicyName from stack output>

CERT=$(aws iot create-keys-and-certificate --set-as-active --certificate-pem-outfile device.pem --private-key-outfile device.key)
CERT_ID=$(echo "$CERT" | jq -r '.certificateId')
CERT_ARN=$(echo "$CERT" | jq -r '.certificateArn')

aws iot attach-policy --policy-name "$POLICY_NAME" --target "$CERT_ARN"
```

Use `$CERT_ID` as `IOT_CERTIFICATE_ID`.

## Revocation

Deactivate the device certificate to revoke access:

```bash
aws iot update-certificate --certificate-id "$CERT_ID" --new-status INACTIVE
```

Subsequent `POST /auth/session` calls return **403 Forbidden**. Existing cookies
expire within `SessionCookieTtlSeconds` (default 1 hour).

## Files

| File                | Purpose                                    |
| ------------------- | ------------------------------------------ |
| `renew-session.sh`  | Calls `/auth/session`, writes cookie file  |
| `apt-repo-proxy.py` | Local HTTP proxy → CloudFront with cookies |
| `systemd/`          | Service and renewal timer units            |
