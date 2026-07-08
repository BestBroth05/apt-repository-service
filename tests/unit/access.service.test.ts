import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config', () => ({
  getDeviceIoTPolicyName: () => 'test-device-policy',
  getSessionCookieTtlSeconds: () => 3600,
  getSigningSecretArn: () => 'arn:aws:secretsmanager:us-east-1:123:secret:test',
  getSigningKeyPairId: () => 'KTEST123',
  getDistributionDomain: () => 'd111111.cloudfront.net',
}));

const validateDeviceCertificate = vi.fn();
const getSecretString = vi.fn();
const signRepositoryCookies = vi.fn();

vi.mock('../../src/integrations/iot/device-identity', () => ({
  validateDeviceCertificate: (...args: unknown[]) => validateDeviceCertificate(...args),
}));

vi.mock('../../src/integrations/secrets/secrets-provider', () => ({
  getSecretString: (...args: unknown[]) => getSecretString(...args),
}));

vi.mock('../../src/integrations/cloudfront/cookie-signer', () => ({
  signRepositoryCookies: (...args: unknown[]) => signRepositoryCookies(...args),
  cookieExpiryIso: (ttl: number) => new Date(Date.now() + ttl * 1000).toISOString(),
}));

const { accessService } = await import('../../src/services/access/access.service');

const VALID_CERT_ID = 'a'.repeat(64);

describe('AccessService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    validateDeviceCertificate.mockResolvedValue({
      certificateId: VALID_CERT_ID,
      certificateArn: 'arn:aws:iot:us-east-1:123:cert/test',
    });
    getSecretString.mockResolvedValue(
      '-----BEGIN PRIVATE KEY-----\nMOCK\n-----END PRIVATE KEY-----',
    );
    signRepositoryCookies.mockReturnValue({
      'CloudFront-Policy': 'policy',
      'CloudFront-Signature': 'sig',
      'CloudFront-Key-Pair-Id': 'KTEST123',
    });
  });

  it('validates certificate and returns signed cookies', async () => {
    const result = await accessService.createSession({ certificateId: VALID_CERT_ID });

    expect(validateDeviceCertificate).toHaveBeenCalledWith(VALID_CERT_ID, 'test-device-policy');
    expect(getSecretString).toHaveBeenCalledWith(
      'arn:aws:secretsmanager:us-east-1:123:secret:test',
    );
    expect(signRepositoryCookies).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'd111111.cloudfront.net',
        keyPairId: 'KTEST123',
        ttlSeconds: 3600,
      }),
    );
    expect(result.cookies['CloudFront-Policy']).toBe('policy');
    expect(result.expiresAt).toBeTruthy();
  });

  it('rejects missing certificateId', async () => {
    await expect(accessService.createSession({})).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });
  });

  it('rejects invalid certificateId format', async () => {
    await expect(accessService.createSession({ certificateId: 'not-valid' })).rejects.toMatchObject(
      { code: 'VALIDATION_ERROR' },
    );
  });
});
