import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { firmwareService } from '../../services/firmware/firmware.service';
import { parseJsonBody } from '../../shared/http/request';
import { ok, toErrorResponse } from '../../shared/http/response';
import { logger } from '../../shared/logging/logger';

/**
 * POST /firmware/upload
 *
 * Thin adapter: it only parses the HTTP request, delegates to the domain service
 * and formats the response. No business logic lives in the handler.
 */
export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context,
): Promise<APIGatewayProxyResult> => {
  const log = logger.child({ handler: 'firmware-upload', requestId: context.awsRequestId });

  try {
    log.info('Received firmware upload request');
    const request = parseJsonBody(event);
    const result = await firmwareService.prepareUpload(request);
    return ok(result);
  } catch (error) {
    return toErrorResponse(error);
  }
};
