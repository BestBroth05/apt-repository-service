# Postman collection

Import these files into Postman to run the manual smoke tests with a GUI:

| File | Purpose |
| ---- | ------- |
| [`apt-repository-service.postman_collection.json`](apt-repository-service.postman_collection.json) | All requests, ordered, with post-response scripts |
| [`apt-dev.postman_environment.json`](apt-dev.postman_environment.json) | Environment template for the `dev` stack |

## Quick start

1. **Import** both files (Postman → Import → drag files).
2. Select the **APT Repository Service (dev)** environment (top-right dropdown).
3. Set **Current value** for:
   - `api_key` — see [docs/testing.md](../docs/testing.md#prerequisites)
   - `certificate_id` — IoT test certificate (see testing.md §6)
4. Run requests **in order** (folders `1. Publish` → `2. Device access` → `3. Revocation`).

The collection **description** (click the collection name → Overview) summarizes setup and links to the full guide.

## Documentation

**[`docs/testing.md`](../docs/testing.md)** is the canonical procedure (curl + AWS CLI + troubleshooting). The Postman collection mirrors the same steps; use whichever you prefer.
