import type { APIGatewayProxyEvent, Context } from 'aws-lambda';

/**
 * Builds a minimal API Gateway (REST proxy) event for unit tests. Only the fields
 * relevant to the handlers are populated; the rest are cast to keep tests concise.
 */
export function buildApiGatewayEvent(
  overrides: { path?: string; body?: unknown } = {},
): APIGatewayProxyEvent {
  const { path = '/', body } = overrides;

  return {
    resource: path,
    path,
    httpMethod: 'POST',
    headers: { 'Content-Type': 'application/json' },
    multiValueHeaders: {},
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    pathParameters: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent['requestContext'],
    body: body === undefined ? null : JSON.stringify(body),
    isBase64Encoded: false,
  };
}

export function buildContext(): Context {
  return { awsRequestId: 'test-request-id', functionName: 'test-function' } as Context;
}
