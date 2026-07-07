import { describe, expect, it } from 'vitest';
import { handler } from '../../src/handlers/firmware-check/index';
import { buildApiGatewayEvent, buildContext } from './helpers';

describe('firmware-check handler', () => {
  it('returns HTTP 200 with an example JSON payload', async () => {
    const response = await handler(
      buildApiGatewayEvent({ path: '/firmware/check', body: { currentVersion: '1.0.0' } }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({ 'Content-Type': 'application/json' });

    const payload = JSON.parse(response.body) as Record<string, unknown>;
    expect(payload).toMatchObject({ example: true, updateAvailable: false });
  });

  it('returns HTTP 200 even when no request body is provided', async () => {
    const response = await handler(
      buildApiGatewayEvent({ path: '/firmware/check' }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
  });
});
