import { describe, expect, it } from 'vitest';
import { handler } from '../../src/handlers/firmware-upload/index';
import { buildApiGatewayEvent, buildContext } from './helpers';

describe('firmware-upload handler', () => {
  it('returns HTTP 200 with an example JSON payload', async () => {
    const response = await handler(
      buildApiGatewayEvent({ path: '/firmware/upload', body: { version: '1.0.0' } }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({ 'Content-Type': 'application/json' });

    const payload = JSON.parse(response.body) as Record<string, unknown>;
    expect(payload).toMatchObject({ example: true });
    expect(payload).toHaveProperty('uploadId');
  });

  it('returns HTTP 200 even when no request body is provided', async () => {
    const response = await handler(
      buildApiGatewayEvent({ path: '/firmware/upload' }),
      buildContext(),
    );

    expect(response.statusCode).toBe(200);
  });

  it('returns HTTP 400 when the request body is not valid JSON', async () => {
    const event = buildApiGatewayEvent({ path: '/firmware/upload' });
    event.body = '{ not-json';

    const response = await handler(event, buildContext());

    expect(response.statusCode).toBe(400);
    const payload = JSON.parse(response.body) as { error: { code: string } };
    expect(payload.error.code).toBe('VALIDATION_ERROR');
  });
});
