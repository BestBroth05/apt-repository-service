import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildApiGatewayEvent, buildContext } from './helpers';

const createUploadSession = vi.fn();

vi.mock('../../src/services/repository/repository.service', () => ({
  repositoryService: {
    createUploadSession: (...args: unknown[]) => createUploadSession(...args),
  },
}));

const { handler } = await import('../../src/handlers/repository-upload/index');

describe('repository-upload handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with upload session on success', async () => {
    createUploadSession.mockResolvedValue({
      publishId: 'abc-123',
      expiresInSeconds: 900,
      files: [],
    });

    const response = await handler(
      buildApiGatewayEvent({
        path: '/repository/upload',
        body: { files: [{ path: 'stable/dists/stable/InRelease' }] },
      }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      publishId: 'abc-123',
      expiresInSeconds: 900,
      files: [],
    });
  });

  it('returns 400 on validation error', async () => {
    const { ValidationError } = await import('../../src/shared/errors/app-error');
    createUploadSession.mockRejectedValue(new ValidationError('Field "files" is required'));

    const response = await handler(
      buildApiGatewayEvent({ path: '/repository/upload', body: {} }),
      buildContext(),
    );

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe('VALIDATION_ERROR');
  });
});
