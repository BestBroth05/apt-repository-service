import { randomUUID } from 'node:crypto';

import { getDistributionId, getRepoBucket, getUploadUrlTtlSeconds } from '../../config';
import { createInvalidation } from '../../integrations/cloudfront/invalidation';
import {
  copyObject,
  getObjectJson,
  objectExists,
  presignPutUrl,
  putObjectJson,
} from '../../integrations/s3/repo-storage';
import { NotFoundError, ValidationError } from '../../shared/errors/app-error';
import { contentTypeForPath } from '../../shared/repo/apt-content-type';
import { logger } from '../../shared/logging/logger';

const SESSION_FILE = '.session.json';
const STAGING_PREFIX = 'staging';
const CURRENT_PREFIX = 'current';
const PATH_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,511}$/;

export interface UploadFileInput {
  readonly path: string;
  readonly contentType?: string;
}

export interface UploadRequest {
  readonly files: readonly UploadFileInput[];
}

export interface UploadFileResult {
  readonly path: string;
  readonly uploadUrl: string;
  readonly requiredHeaders: Record<string, string>;
}

export interface UploadResponse {
  readonly publishId: string;
  readonly expiresInSeconds: number;
  readonly files: readonly UploadFileResult[];
}

export interface ActivateRequest {
  readonly publishId: string;
}

export interface ActivateResponse {
  readonly publishId: string;
  readonly filesPublished: number;
  readonly invalidationId: string;
}

export interface SessionManifest {
  readonly publishId: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly files: readonly { path: string; contentType: string }[];
}

export class RepositoryService {
  private readonly log = logger.child({ component: 'RepositoryService' });

  async createUploadSession(input: unknown): Promise<UploadResponse> {
    const request = parseUploadRequest(input);
    const bucket = getRepoBucket();
    const expiresInSeconds = getUploadUrlTtlSeconds();
    const publishId = randomUUID();
    const stagingPrefix = `${STAGING_PREFIX}/${publishId}`;

    this.log.info('Creating upload session', { publishId, fileCount: request.files.length });

    const files: UploadFileResult[] = [];
    const sessionFiles: { path: string; contentType: string }[] = [];

    for (const file of request.files) {
      const contentType = contentTypeForPath(file.path, file.contentType);
      const key = `${stagingPrefix}/${file.path}`;
      const uploadUrl = await presignPutUrl({
        bucket,
        key,
        contentType,
        expiresInSeconds,
      });

      files.push({
        path: file.path,
        uploadUrl,
        requiredHeaders: { 'Content-Type': contentType },
      });
      sessionFiles.push({ path: file.path, contentType });
    }

    const now = new Date();
    const session: SessionManifest = {
      publishId,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + expiresInSeconds * 1000).toISOString(),
      files: sessionFiles,
    };

    await putObjectJson(bucket, `${stagingPrefix}/${SESSION_FILE}`, session);

    return { publishId, expiresInSeconds, files };
  }

  async activateRepository(input: unknown): Promise<ActivateResponse> {
    const request = parseActivateRequest(input);
    const bucket = getRepoBucket();
    const distributionId = getDistributionId();
    const stagingPrefix = `${STAGING_PREFIX}/${request.publishId}`;
    const sessionKey = `${stagingPrefix}/${SESSION_FILE}`;

    const session = await getObjectJson<SessionManifest>(bucket, sessionKey);
    if (!session) {
      throw new NotFoundError(`Upload session "${request.publishId}" not found`);
    }

    this.log.info('Activating repository', {
      publishId: request.publishId,
      fileCount: session.data.files.length,
    });

    const missing: string[] = [];
    for (const file of session.data.files) {
      const key = `${stagingPrefix}/${file.path}`;
      if (!(await objectExists(bucket, key))) {
        missing.push(file.path);
      }
    }

    if (missing.length > 0) {
      throw new ValidationError('One or more expected files are missing from staging', {
        missingFiles: missing,
      });
    }

    const copyOrder = sortCopyOrder(session.data.files.map((f) => f.path));
    for (const path of copyOrder) {
      const sourceKey = `${stagingPrefix}/${path}`;
      const destKey = `${CURRENT_PREFIX}/${path}`;
      await copyObject(bucket, sourceKey, destKey);
    }

    const invalidationId = await createInvalidation({
      distributionId,
      paths: ['/*'],
    });

    this.log.info('Repository activated', {
      publishId: request.publishId,
      filesPublished: copyOrder.length,
      invalidationId,
    });

    return {
      publishId: request.publishId,
      filesPublished: copyOrder.length,
      invalidationId,
    };
  }
}

export const repositoryService = new RepositoryService();

/** Copies pool/Packages first; Release/InRelease last so apt metadata stays consistent. */
export function sortCopyOrder(paths: readonly string[]): string[] {
  const priority = (path: string): number => {
    const base = path.split('/').pop() ?? path;
    if (base === 'Release' || base === 'InRelease' || base === 'Release.gpg') return 2;
    if (path.includes('/pool/') || base.startsWith('Packages')) return 0;
    return 1;
  };

  return [...paths].sort((a, b) => priority(a) - priority(b) || a.localeCompare(b));
}

function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return input as Record<string, unknown>;
}

function requireString(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`Field "${field}" is required and must be a non-empty string`);
  }
  return value.trim();
}

function parseUploadRequest(input: unknown): UploadRequest {
  const record = asRecord(input);
  const rawFiles = record.files;

  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    throw new ValidationError('Field "files" is required and must be a non-empty array');
  }

  const files: UploadFileInput[] = rawFiles.map((item, index) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new ValidationError(`Field "files[${index}]" must be an object`);
    }
    const fileRecord = item as Record<string, unknown>;
    const path = requireString(fileRecord, 'path');

    if (path.includes('..') || path.startsWith('/') || !PATH_PATTERN.test(path)) {
      throw new ValidationError(`Field "files[${index}].path" contains invalid characters`);
    }

    const contentType =
      fileRecord.contentType === undefined
        ? undefined
        : typeof fileRecord.contentType === 'string' && fileRecord.contentType.trim() !== ''
          ? fileRecord.contentType.trim()
          : (() => {
              throw new ValidationError(`Field "files[${index}].contentType" must be a string`);
            })();

    return contentType ? { path, contentType } : { path };
  });

  const paths = new Set<string>();
  for (const file of files) {
    if (paths.has(file.path)) {
      throw new ValidationError(`Duplicate file path: "${file.path}"`);
    }
    paths.add(file.path);
  }

  return { files };
}

function parseActivateRequest(input: unknown): ActivateRequest {
  const record = asRecord(input);
  const publishId = requireString(record, 'publishId');

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publishId)) {
    throw new ValidationError('Field "publishId" must be a valid UUID');
  }

  return { publishId };
}
