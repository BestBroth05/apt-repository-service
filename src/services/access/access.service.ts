import {
  getDeviceIoTPolicyName,
  getDistributionDomain,
  getSessionCookieTtlSeconds,
  getSigningKeyPairId,
  getSigningSecretArn,
} from '../../config';
import {
  cookieExpiryIso,
  signRepositoryCookies,
} from '../../integrations/cloudfront/cookie-signer';
import { validateDeviceCertificate } from '../../integrations/iot/device-identity';
import { getSecretString } from '../../integrations/secrets/secrets-provider';
import { ValidationError } from '../../shared/errors/app-error';
import { logger } from '../../shared/logging/logger';

const CERTIFICATE_ID_PATTERN = /^[a-f0-9]{64}$/i;

export interface AuthSessionRequest {
  readonly certificateId: string;
}

export interface AuthSessionResponse {
  readonly cookies: Record<string, string>;
  readonly expiresAt: string;
}

export class AccessService {
  private readonly log = logger.child({ component: 'AccessService' });

  /**
   * Validates the device IoT certificate and returns short-lived CloudFront signed
   * cookies for APT repository download.
   */
  async createSession(input: unknown): Promise<AuthSessionResponse> {
    const request = parseAuthSessionRequest(input);
    const policyName = getDeviceIoTPolicyName();
    const ttlSeconds = getSessionCookieTtlSeconds();

    const identity = await validateDeviceCertificate(request.certificateId, policyName);

    this.log.info('Device certificate validated', {
      certificateId: identity.certificateId,
    });

    const privateKey = await getSecretString(getSigningSecretArn());
    const cookies = signRepositoryCookies({
      domain: getDistributionDomain(),
      keyPairId: getSigningKeyPairId(),
      privateKey,
      ttlSeconds,
    });

    const expiresAt = cookieExpiryIso(ttlSeconds);

    this.log.info('Signed cookies issued', {
      certificateId: identity.certificateId,
      expiresAt,
    });

    return { cookies, expiresAt };
  }
}

export const accessService = new AccessService();

function parseAuthSessionRequest(input: unknown): AuthSessionRequest {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const record = input as Record<string, unknown>;
  const certificateId = record.certificateId;

  if (typeof certificateId !== 'string' || certificateId.trim() === '') {
    throw new ValidationError('Field "certificateId" is required and must be a non-empty string');
  }

  const normalized = certificateId.trim();
  if (!CERTIFICATE_ID_PATTERN.test(normalized)) {
    throw new ValidationError('Field "certificateId" must be a valid IoT certificate ID');
  }

  return { certificateId: normalized };
}
