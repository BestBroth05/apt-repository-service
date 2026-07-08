# API contract

The **authoritative API contract** for this service is the OpenAPI 3.1 specification:

| Resource              | Path                                                |
| --------------------- | --------------------------------------------------- |
| OpenAPI spec          | [`docs/openapi/openapi.yaml`](openapi/openapi.yaml) |
| Swagger UI            | [`docs/swagger/index.html`](swagger/index.html)     |
| Architecture diagrams | [`docs/diagrams/`](diagrams/)                       |
| Manual smoke tests    | [`docs/testing.md`](testing.md)                     |
| Postman collection    | [`postman/`](../postman/)                           |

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

Device authentication and APT downloads via CloudFront are documented only to the
extent implemented. Future milestones will extend the spec.

## Keeping the spec in sync

When changing request/response shapes or HTTP status codes, update
`docs/openapi/openapi.yaml` in the same change and run `npm run openapi:lint`.
