import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

/**
 * Adapter for Secrets Manager with a small module-level cache. The signing
 * private key is immutable for the life of the stack, so caching it across warm
 * invocations avoids repeated Secrets Manager calls (used by /auth/session in the
 * next milestone).
 */
const client = new SecretsManagerClient({});
const cache = new Map<string, string>();

export async function getSecretString(secretId: string): Promise<string> {
  const cached = cache.get(secretId);
  if (cached !== undefined) return cached;

  const res = await client.send(new GetSecretValueCommand({ SecretId: secretId }));
  if (res.SecretString === undefined) {
    throw new Error(`Secret ${secretId} has no string value`);
  }

  cache.set(secretId, res.SecretString);
  return res.SecretString;
}

/** Test-only helper to reset the in-memory cache between cases. */
export function clearSecretCache(): void {
  cache.clear();
}
