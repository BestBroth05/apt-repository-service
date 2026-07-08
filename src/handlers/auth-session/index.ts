import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { accessService } from '../../services/access/access.service';
import { parseJsonBody } from '../../shared/http/request';
import { ok, toErrorResponse } from '../../shared/http/response';
import { logger } from '../../shared/logging/logger';

/**
 * POST /auth/session
 *
 * Validates device IoT certificate identity and returns CloudFront signed cookies.
 */
export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context,
): Promise<APIGatewayProxyResult> => {
  const log = logger.child({ handler: 'auth-session', requestId: context.awsRequestId });

  try {
    log.info('Received auth session request');
    const request = parseJsonBody(event);
    const result = await accessService.createSession(request);
    return ok(result);
  } catch (error) {
    return toErrorResponse(error);
  }
};
