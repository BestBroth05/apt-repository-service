import {
  DescribeCertificateCommand,
  IoTClient,
  ListAttachedPoliciesCommand,
} from '@aws-sdk/client-iot';

import { ForbiddenError, NotFoundError } from '../../shared/errors/app-error';

const client = new IoTClient({});

export interface CertificateValidationResult {
  readonly certificateId: string;
  readonly certificateArn: string;
}

/** Validates an IoT device certificate is active and has the expected policy attached. */
export async function validateDeviceCertificate(
  certificateId: string,
  expectedPolicyName: string,
): Promise<CertificateValidationResult> {
  const description = await describeCertificate(certificateId);
  assertCertificateActive(description.status, certificateId);

  const certificateArn = description.certificateArn;
  if (!certificateArn) {
    throw new NotFoundError(`Certificate "${certificateId}" not found`);
  }

  await assertPolicyAttached(certificateArn, expectedPolicyName);

  return { certificateId, certificateArn };
}

async function describeCertificate(certificateId: string) {
  try {
    const res = await client.send(new DescribeCertificateCommand({ certificateId }));
    if (!res.certificateDescription) {
      throw new NotFoundError(`Certificate "${certificateId}" not found`);
    }
    return res.certificateDescription;
  } catch (error) {
    if (isNotFound(error)) {
      throw new NotFoundError(`Certificate "${certificateId}" not found`);
    }
    throw error;
  }
}

function assertCertificateActive(status: string | undefined, certificateId: string): void {
  if (status === 'ACTIVE') return;

  if (status === 'INACTIVE' || status === 'REVOKED') {
    throw new ForbiddenError(`Device certificate "${certificateId}" is revoked or inactive`);
  }

  throw new ForbiddenError(
    `Device certificate "${certificateId}" is not active (status: ${status ?? 'unknown'})`,
  );
}

async function assertPolicyAttached(
  certificateArn: string,
  expectedPolicyName: string,
): Promise<void> {
  const res = await client.send(new ListAttachedPoliciesCommand({ target: certificateArn }));

  const attached = (res.policies ?? []).some((policy) => policy.policyName === expectedPolicyName);
  if (!attached) {
    throw new ForbiddenError(
      `Device certificate is not authorized (missing policy "${expectedPolicyName}")`,
    );
  }
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const name = (error as { name?: string }).name;
  return name === 'ResourceNotFoundException';
}
