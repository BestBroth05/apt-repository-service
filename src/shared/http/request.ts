import type { APIGatewayProxyEvent } from 'aws-lambda';
import { ValidationError } from '../errors/app-error';

/**
 * Safely parses a JSON request body from an API Gateway (proxy) event.
 * Returns an empty object when there is no body. Throws ValidationError on
 * malformed JSON so the handler can return a clean 400.
 */
export function parseJsonBody<T = Record<string, unknown>>(event: APIGatewayProxyEvent): T {
  if (!event.body) {
    return {} as T;
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf-8')
    : event.body;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }
}
