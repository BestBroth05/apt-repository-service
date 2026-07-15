import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sortCopyOrder } from '../../src/services/repository/repository.service';

vi.mock('../../src/config', () => ({
  getRepoBucket: () => 'test-bucket',
  getUploadUrlTtlSeconds: () => 900,
  getDistributionId: () => 'DIST123',
}));

const presignPutUrl = vi.fn();
const putObjectJson = vi.fn();
const getObjectJson = vi.fn();
const objectExists = vi.fn();
const copyObject = vi.fn();
const createInvalidation = vi.fn();

vi.mock('../../src/integrations/s3/repo-storage', () => ({
  presignPutUrl: (...args: unknown[]) => presignPutUrl(...args),
  putObjectJson: (...args: unknown[]) => putObjectJson(...args),
  getObjectJson: (...args: unknown[]) => getObjectJson(...args),
  objectExists: (...args: unknown[]) => objectExists(...args),
  copyObject: (...args: unknown[]) => copyObject(...args),
}));

vi.mock('../../src/integrations/cloudfront/invalidation', () => ({
  createInvalidation: (...args: unknown[]) => createInvalidation(...args),
}));

const { repositoryService } = await import('../../src/services/repository/repository.service');

describe('sortCopyOrder', () => {
  it('copies pool and Packages before Release metadata', () => {
    const paths = [
      'stable/dists/stable/Release',
      'stable/dists/stable/InRelease',
      'stable/pool/main/n/pkg.deb',
      'stable/dists/stable/main/binary-arm64/Packages',
    ];

    const ordered = sortCopyOrder(paths);

    expect(ordered.indexOf('stable/pool/main/n/pkg.deb')).toBeLessThan(
      ordered.indexOf('stable/dists/stable/Release'),
    );
    expect(ordered.indexOf('stable/dists/stable/main/binary-arm64/Packages')).toBeLessThan(
      ordered.indexOf('stable/dists/stable/InRelease'),
    );
  });
});

describe('RepositoryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    presignPutUrl.mockResolvedValue('https://s3.example.com/presigned');
    putObjectJson.mockResolvedValue(undefined);
    createInvalidation.mockResolvedValue('INV123');
  });

  describe('createUploadSession', () => {
    it('returns presigned URLs and writes the session file', async () => {
      const result = await repositoryService.createUploadSession({
        files: [{ path: 'stable/dists/stable/InRelease' }],
      });

      expect(result.publishId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(result.expiresInSeconds).toBe(900);
      expect(result.files).toHaveLength(1);
      expect(result.files[0]?.uploadUrl).toBe('https://s3.example.com/presigned');
      expect(result.files[0]?.requiredHeaders['Content-Type']).toBe('text/plain');

      expect(presignPutUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: 'test-bucket',
          key: expect.stringContaining('staging/'),
          expiresInSeconds: 900,
        }),
      );
      expect(putObjectJson).toHaveBeenCalledWith(
        'test-bucket',
        expect.stringContaining('.session.json'),
        expect.objectContaining({ publishId: result.publishId }),
      );
    });

    it('rejects empty files array', async () => {
      await expect(repositoryService.createUploadSession({ files: [] })).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('rejects duplicate paths', async () => {
      await expect(
        repositoryService.createUploadSession({
          files: [{ path: 'stable/a' }, { path: 'stable/a' }],
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });

  describe('activateRepository', () => {
    const publishId = '550e8400-e29b-41d4-a716-446655440000';

    it('validates, copies files, and invalidates CloudFront', async () => {
      getObjectJson.mockResolvedValue({
        data: {
          publishId,
          createdAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2026-01-01T00:15:00.000Z',
          files: [{ path: 'stable/dists/stable/InRelease', contentType: 'text/plain' }],
        },
      });
      objectExists.mockResolvedValue(true);

      const result = await repositoryService.activateRepository({ publishId });

      expect(result.filesPublished).toBe(1);
      expect(result.invalidationId).toBe('INV123');
      expect(copyObject).toHaveBeenCalledWith(
        'test-bucket',
        `staging/${publishId}/stable/dists/stable/InRelease`,
        'current/stable/dists/stable/InRelease',
      );
      expect(createInvalidation).toHaveBeenCalledWith({
        distributionId: 'DIST123',
        paths: ['/*'],
      });
    });

    it('returns 404 when session does not exist', async () => {
      getObjectJson.mockResolvedValue(null);

      await expect(repositoryService.activateRepository({ publishId })).rejects.toMatchObject({
        code: 'NOT_FOUND',
        statusCode: 404,
      });
    });

    it('returns 400 when staged files are missing', async () => {
      getObjectJson.mockResolvedValue({
        data: {
          publishId,
          createdAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2026-01-01T00:15:00.000Z',
          files: [{ path: 'stable/missing.deb', contentType: 'application/octet-stream' }],
        },
      });
      objectExists.mockResolvedValue(false);

      await expect(repositoryService.activateRepository({ publishId })).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        statusCode: 400,
      });
    });
  });
});
