// docs/swagger.cjs — Loads OpenAPI YAML for classic swagger-ui-express
const path = require('path');
const fs = require('fs');
const YAML = require('yaml');

const openapiPath = path.join(__dirname, 'openapi', 'openapi.yaml');
const swaggerSpec = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));

// swagger-ui-dist@4 (classic UI) only supports OpenAPI 3.0.x.
// Keep docs/openapi/openapi.yaml as 3.1 source of truth; adapt a copy for Swagger UI.
swaggerSpec.openapi = '3.0.3';
if (swaggerSpec.info && swaggerSpec.info.license && swaggerSpec.info.license.identifier) {
  delete swaggerSpec.info.license.identifier;
}

// Short description so the classic endpoint list shows above the fold.
if (swaggerSpec.info) {
  swaggerSpec.info.description =
    'Management-plane REST API for publishing a private Debian APT repository (S3 + CloudFront).\n\n' +
    '**Auth:** `x-api-key` on `/repository/*`. Devices use `POST /auth/session` (IoT certificate → signed cookies).';
}

module.exports = swaggerSpec;
