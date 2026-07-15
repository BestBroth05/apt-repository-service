import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { logger } from '../../shared/logging/logger';
import { OPENAPI_YAML } from './openapi-source';

/**
 * GET /swagger — classic Swagger UI (CDN assets).
 * GET /swagger/openapi.yaml — OpenAPI contract (adapted for swagger-ui v4).
 */
export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context,
): Promise<APIGatewayProxyResult> => {
  const log = logger.child({ handler: 'swagger', requestId: context.awsRequestId });
  const path = event.path ?? '';

  try {
    if (path.endsWith('/openapi.yaml') || path.endsWith('/openapi.yml')) {
      log.info('Serving OpenAPI YAML');
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/yaml; charset=utf-8',
          'Cache-Control': 'public, max-age=60',
          'Access-Control-Allow-Origin': '*',
        },
        body: adaptOpenApiForClassicUi(OPENAPI_YAML),
      };
    }

    log.info('Serving Swagger UI');
    const stage = event.requestContext.stage || 'dev';
    const openApiUrl = `/${stage}/swagger/openapi.yaml`;

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
      body: swaggerHtml(openApiUrl),
    };
  } catch (error) {
    log.error('Swagger handler failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      }),
    };
  }
};

/** swagger-ui@4 only supports OpenAPI 3.0.x — adapt a copy for rendering. */
function adaptOpenApiForClassicUi(yamlText: string): string {
  return yamlText
    .replace(/^openapi:\s*['"]?3\.1\.0['"]?\s*$/m, 'openapi: 3.0.3')
    .replace(/^\s*identifier:\s*LicenseRef-Proprietary\s*$/m, '');
}

function swaggerHtml(openApiUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>APT Repository Service API</title>
    <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@4.19.1/swagger-ui.css" />
    <link rel="icon" type="image/png" href="https://unpkg.com/swagger-ui-dist@4.19.1/favicon-32x32.png" sizes="32x32" />
    <style>
      .swagger-ui .topbar .download-url-wrapper { display: none }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@4.19.1/swagger-ui-bundle.js" charset="UTF-8"></script>
    <script src="https://unpkg.com/swagger-ui-dist@4.19.1/swagger-ui-standalone-preset.js" charset="UTF-8"></script>
    <script>
      window.onload = function () {
        window.ui = SwaggerUIBundle({
          url: ${JSON.stringify(openApiUrl)},
          dom_id: '#swagger-ui',
          deepLinking: true,
          presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
          plugins: [SwaggerUIBundle.plugins.DownloadUrl],
          layout: 'StandaloneLayout',
        });
      };
    </script>
  </body>
</html>`;
}
