import type { APIGatewayProxyResult } from 'aws-lambda';
import { AppError } from '../errors/app-error';
import { logger } from '../logging/logger';

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
};

export function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

export function ok(body: unknown): APIGatewayProxyResult {
  return json(200, body);
}

export function created(body: unknown): APIGatewayProxyResult {
  return json(201, body);
}

/**
 * Maps any thrown value to a safe HTTP response. Known AppErrors expose their
 * status/code; anything else is logged and returned as a generic 500 so internal
 * details never leak to the caller.
 */
export function toErrorResponse(error: unknown): APIGatewayProxyResult {
  if (error instanceof AppError) {
    logger.warn('Handled application error', {
      code: error.code,
      statusCode: error.statusCode,
      message: error.message,
    });
    return json(error.statusCode, {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
  }

  logger.error('Unhandled error', {
    message: error instanceof Error ? error.message : String(error),
  });
  return json(500, {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
  });
}
