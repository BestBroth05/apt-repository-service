import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { repositoryService } from '../../services/repository/repository.service';
import { parseJsonBody } from '../../shared/http/request';
import { ok, toErrorResponse } from '../../shared/http/response';
import { logger } from '../../shared/logging/logger';

/**
 * POST /repository/upload
 *
 * Returns presigned S3 PUT URLs for uploading an APT repository tree to staging.
 */
export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context,
): Promise<APIGatewayProxyResult> => {
  const log = logger.child({ handler: 'repository-upload', requestId: context.awsRequestId });

  try {
    log.info('Received repository upload request');
    const request = parseJsonBody(event);
    const result = await repositoryService.createUploadSession(request);
    return ok(result);
  } catch (error) {
    return toErrorResponse(error);
  }
};
