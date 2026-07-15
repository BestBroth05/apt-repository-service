import { getSignedCookies, type CloudfrontSignedCookiesOutput } from '@aws-sdk/cloudfront-signer';

export interface SignCookiesParams {
  readonly domain: string;
  readonly keyPairId: string;
  readonly privateKey: string;
  readonly ttlSeconds: number;
}

/** Generates CloudFront signed cookies scoped to the distribution domain. */
export function signRepositoryCookies(params: SignCookiesParams): Record<string, string> {
  const epoch = Math.floor(Date.now() / 1000) + params.ttlSeconds;
  const resource = `https://${params.domain}/*`;

  const policy = JSON.stringify({
    Statement: [
      {
        Resource: resource,
        Condition: {
          DateLessThan: {
            'AWS:EpochTime': epoch,
          },
        },
      },
    ],
  });

  const signed = getSignedCookies({
    keyPairId: params.keyPairId,
    privateKey: params.privateKey,
    policy,
  });

  return toCookieRecord(signed);
}

function toCookieRecord(output: CloudfrontSignedCookiesOutput): Record<string, string> {
  return Object.fromEntries(
    Object.entries(output).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

export function cookieExpiryIso(ttlSeconds: number): string {
  return new Date(Date.now() + ttlSeconds * 1000).toISOString();
}
