import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { repositoryService } from '../../services/repository/repository.service';
import { parseJsonBody } from '../../shared/http/request';
import { ok, toErrorResponse } from '../../shared/http/response';
import { logger } from '../../shared/logging/logger';

/**
 * POST /repository/activate
 *
 * Validates staged files, copies them to the live prefix, and invalidates CloudFront.
 */
export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context,
): Promise<APIGatewayProxyResult> => {
  const log = logger.child({ handler: 'repository-activate', requestId: context.awsRequestId });

  try {
    log.info('Received repository activate request');
    const request = parseJsonBody(event);
    const result = await repositoryService.activateRepository(request);
    return ok(result);
  } catch (error) {
    return toErrorResponse(error);
  }
};
