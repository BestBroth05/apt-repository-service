import { describe, expect, it } from 'vitest';

import { buildApiGatewayEvent, buildContext } from './helpers';

const { handler } = await import('../../src/handlers/auth-session/index');

describe('auth-session handler', () => {
  it('returns 501 Not Implemented', async () => {
    const response = await handler(
      buildApiGatewayEvent({ path: '/auth/session', body: {} }),
      buildContext(),
    );

    expect(response.statusCode).toBe(501);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe('NOT_IMPLEMENTED');
    expect(body.error.message).toContain('not implemented');
  });
});
