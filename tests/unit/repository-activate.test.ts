import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildApiGatewayEvent, buildContext } from './helpers';

const activateRepository = vi.fn();

vi.mock('../../src/services/repository/repository.service', () => ({
  repositoryService: {
    activateRepository: (...args: unknown[]) => activateRepository(...args),
  },
}));

const { handler } = await import('../../src/handlers/repository-activate/index');

describe('repository-activate handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with activation result on success', async () => {
    activateRepository.mockResolvedValue({
      publishId: '550e8400-e29b-41d4-a716-446655440000',
      filesPublished: 2,
      invalidationId: 'INV123',
    });

    const response = await handler(
      buildApiGatewayEvent({
        path: '/repository/activate',
        body: { publishId: '550e8400-e29b-41d4-a716-446655440000' },
      }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      publishId: '550e8400-e29b-41d4-a716-446655440000',
      filesPublished: 2,
      invalidationId: 'INV123',
    });
  });

  it('returns 404 when session is not found', async () => {
    const { NotFoundError } = await import('../../src/shared/errors/app-error');
    activateRepository.mockRejectedValue(new NotFoundError('session not found'));

    const response = await handler(
      buildApiGatewayEvent({
        path: '/repository/activate',
        body: { publishId: '550e8400-e29b-41d4-a716-446655440000' },
      }),
      buildContext(),
    );

    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.body).error.code).toBe('NOT_FOUND');
  });
});
