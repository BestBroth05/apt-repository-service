# API contract

The **authoritative API contract** for this service is the OpenAPI 3.1 specification:

| Resource              | Path                                                |
| --------------------- | --------------------------------------------------- |
| OpenAPI spec          | [`docs/openapi/openapi.yaml`](openapi/openapi.yaml) |
| Swagger UI            | `GET /swagger` (deployed) or `npm run docs:serve` |
| Architecture diagrams | [`docs/diagrams/`](diagrams/)                       |
| Manual smoke tests    | [`docs/testing.md`](testing.md)                     |
| Postman collection    | [`postman/`](../postman/)                           |
| Customer deployment   | [`docs/handoff/customer-deployment.md`](handoff/customer-deployment.md) |
| Firmware / device cfg | [`docs/handoff/firmware-and-device-config.md`](handoff/firmware-and-device-config.md) |
| **Entrega al cliente (ES)** | [`docs/handoff/es/README.md`](handoff/es/README.md) |

## Viewing the documentation locally

```bash
npm run docs:serve
# Open http://localhost:8080/swagger/
```

Validate the spec:

```bash
npm run openapi:lint
```

## Endpoints (v1.0)

| Method | Path                   | Auth                          | Status |
| ------ | ---------------------- | ----------------------------- | ------ |
| POST   | `/repository/upload`   | API Key                       | Live   |
| POST   | `/repository/activate` | API Key                       | Live   |
| POST   | `/auth/session`        | Device auth (IoT certificate) | Live   |
| GET    | `https://{cf}/{path}`  | CloudFront signed cookies     | Live   |

APT downloads go through **CloudFront**, not API Gateway. Documented in OpenAPI
under the **Download** tag (`GET /{objectKey}`).

## Keeping the spec in sync

When changing request/response shapes or HTTP status codes, update
`docs/openapi/openapi.yaml` in the same change and run `npm run openapi:lint`.
