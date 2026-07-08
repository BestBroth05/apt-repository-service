import { describe, expect, it, vi } from 'vitest';

const getSignedCookies = vi.fn();

vi.mock('@aws-sdk/cloudfront-signer', () => ({
  getSignedCookies: (...args: unknown[]) => getSignedCookies(...args),
}));

const { signRepositoryCookies, cookieExpiryIso } =
  await import('../../src/integrations/cloudfront/cookie-signer');

describe('cookie-signer', () => {
  it('signs cookies scoped to distribution domain', () => {
    getSignedCookies.mockReturnValue({
      'CloudFront-Policy': 'p',
      'CloudFront-Signature': 's',
      'CloudFront-Key-Pair-Id': 'K123',
    });

    const cookies = signRepositoryCookies({
      domain: 'd111111.cloudfront.net',
      keyPairId: 'K123',
      privateKey: 'pem-key',
      ttlSeconds: 3600,
    });

    expect(cookies['CloudFront-Policy']).toBe('p');
    expect(getSignedCookies).toHaveBeenCalledWith(
      expect.objectContaining({
        keyPairId: 'K123',
        privateKey: 'pem-key',
        policy: expect.stringContaining('https://d111111.cloudfront.net/*'),
      }),
    );
  });

  it('computes ISO expiry timestamp', () => {
    const iso = cookieExpiryIso(60);
    expect(new Date(iso).getTime()).toBeGreaterThan(Date.now());
  });
});
