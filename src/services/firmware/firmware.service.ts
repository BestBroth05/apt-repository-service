import { logger } from '../../shared/logging/logger';

/**
 * Firmware domain service.
 *
 * NOTE: This is an intentional skeleton -- no business logic is implemented yet.
 * When implemented, this service will orchestrate firmware storage in S3, the
 * generation of CloudFront signed URLs and secret retrieval from Secrets Manager,
 * all through adapters defined under src/integrations. The request/result shapes
 * below are placeholders and are expected to evolve.
 */

export type FirmwareUploadRequest = Record<string, unknown>;

export interface FirmwareUploadResult {
  message: string;
  uploadId: string;
  example: true;
}

export type FirmwareCheckRequest = Record<string, unknown>;

export interface FirmwareCheckResult {
  message: string;
  updateAvailable: boolean;
  example: true;
}

export class FirmwareService {
  private readonly log = logger.child({ component: 'FirmwareService' });

  async prepareUpload(_request: FirmwareUploadRequest): Promise<FirmwareUploadResult> {
    this.log.info('prepareUpload invoked (placeholder, no business logic yet)');
    return {
      message: 'Firmware upload endpoint is ready. Business logic will be implemented later.',
      uploadId: 'example-upload-id',
      example: true,
    };
  }

  async checkForUpdate(_request: FirmwareCheckRequest): Promise<FirmwareCheckResult> {
    this.log.info('checkForUpdate invoked (placeholder, no business logic yet)');
    return {
      message: 'Firmware check endpoint is ready. Business logic will be implemented later.',
      updateAvailable: false,
      example: true,
    };
  }
}

export const firmwareService = new FirmwareService();
