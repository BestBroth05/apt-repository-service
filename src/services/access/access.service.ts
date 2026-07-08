import { NotImplementedError } from '../../shared/errors/app-error';

export interface AuthSessionRequest {
  readonly deviceId?: string;
}

export interface AuthSessionResponse {
  readonly cookies: Record<string, string>;
  readonly expiresAt: string;
}

export class AccessService {
  /** Placeholder for device authentication (next milestone). */
  createSession(_input: unknown): Promise<AuthSessionResponse> {
    throw new NotImplementedError(
      'Device authentication is not implemented yet. This endpoint will be replaced with device-identity-based authentication in the next milestone.',
    );
  }
}

export const accessService = new AccessService();
