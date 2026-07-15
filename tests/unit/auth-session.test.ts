import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildApiGatewayEvent, buildContext } from './helpers';

const createSession = vi.fn();

vi.mock('../../src/services/access/access.service', () => ({
  accessService: {
    createSession: (...args: unknown[]) => createSession(...args),
  },
}));

const { handler } = await import('../../src/handlers/auth-session/index');

const VALID_CERT_ID = 'b'.repeat(64);

describe('auth-session handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with signed cookies on success', async () => {
    createSession.mockResolvedValue({
      cookies: { 'CloudFront-Policy': 'policy' },
      expiresAt: '2026-07-08T12:00:00.000Z',
    });

    const response = await handler(
      buildApiGatewayEvent({
        path: '/auth/session',
        body: { certificateId: VALID_CERT_ID },
      }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      cookies: { 'CloudFront-Policy': 'policy' },
      expiresAt: '2026-07-08T12:00:00.000Z',
    });
  });

  it('returns 403 when certificate is revoked', async () => {
    const { ForbiddenError } = await import('../../src/shared/errors/app-error');
    createSession.mockRejectedValue(new ForbiddenError('Device certificate is revoked'));

    const response = await handler(
      buildApiGatewayEvent({
        path: '/auth/session',
        body: { certificateId: VALID_CERT_ID },
      }),
      buildContext(),
    );

    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe('FORBIDDEN');
  });
});
