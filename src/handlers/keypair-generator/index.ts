import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { request as httpsRequest } from 'node:https';
import type { CloudFormationCustomResourceEvent, Context } from 'aws-lambda';
import {
  GetSecretValueCommand,
  PutSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { logger } from '../../shared/logging/logger';

/**
 * CloudFormation custom resource that provisions the CloudFront signing key pair
 * as pure IaC:
 *   - Create: generate RSA-2048, store the PRIVATE key in Secrets Manager, and
 *     return the PUBLIC key (PEM) as `Data.PublicKeyPem` for the stack to feed
 *     into AWS::CloudFront::PublicKey.
 *   - Update: reuse the stored private key and re-derive the same public key, so
 *     the CloudFront PublicKey never changes (and existing signed cookies keep working).
 *   - Delete: no-op (the secret is owned/removed by the stack).
 *
 * It ALWAYS sends a response to CloudFormation, otherwise the stack would hang.
 */
const secrets = new SecretsManagerClient({});
const PLACEHOLDER = 'PENDING_KEYPAIR_GENERATION';

type ResponseStatus = 'SUCCESS' | 'FAILED';

export const handler = async (
  event: CloudFormationCustomResourceEvent,
  context: Context,
): Promise<void> => {
  const log = logger.child({
    handler: 'keypair-generator',
    requestId: context.awsRequestId,
    requestType: event.RequestType,
  });

  try {
    if (event.RequestType === 'Delete') {
      log.info('Delete request; nothing to do (secret is stack-owned)');
      await sendResponse(event, context, 'SUCCESS', {});
      return;
    }

    const secretId = String(event.ResourceProperties.SecretId ?? '');
    if (!secretId) {
      throw new Error('Custom resource property "SecretId" is required');
    }

    let publicKeyPem: string;
    const existing = event.RequestType === 'Update' ? await getStoredPrivateKey(secretId) : null;

    if (existing) {
      log.info('Reusing existing private key; deriving public key');
      publicKeyPem = derivePublicKey(existing);
    } else {
      log.info('Generating new RSA-2048 key pair');
      const pair = generatePair();
      await secrets.send(
        new PutSecretValueCommand({ SecretId: secretId, SecretString: pair.privateKeyPem }),
      );
      publicKeyPem = pair.publicKeyPem;
    }

    await sendResponse(
      event,
      context,
      'SUCCESS',
      { PublicKeyPem: publicKeyPem },
      physicalId(secretId),
    );
  } catch (error) {
    log.error('KeyPair custom resource failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    // Never fail a Delete: that would block stack rollback/teardown.
    const status: ResponseStatus = event.RequestType === 'Delete' ? 'SUCCESS' : 'FAILED';
    await sendResponse(event, context, status, {});
  }
};

function generatePair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: String(publicKey), privateKeyPem: String(privateKey) };
}

function derivePublicKey(privateKeyPem: string): string {
  return String(createPublicKey(privateKeyPem).export({ type: 'spki', format: 'pem' }));
}

async function getStoredPrivateKey(secretId: string): Promise<string | null> {
  try {
    const res = await secrets.send(new GetSecretValueCommand({ SecretId: secretId }));
    const value = res.SecretString;
    if (!value || value === PLACEHOLDER) return null;
    return value;
  } catch (error) {
    if ((error as { name?: string }).name === 'ResourceNotFoundException') return null;
    throw error;
  }
}

function physicalId(secretId: string): string {
  return `${secretId}::cf-keypair`;
}

/** Sends the response document to the pre-signed CloudFormation ResponseURL. */
function sendResponse(
  event: CloudFormationCustomResourceEvent,
  context: Context,
  status: ResponseStatus,
  data: Record<string, unknown>,
  physicalResourceId?: string,
): Promise<void> {
  const existingId = 'PhysicalResourceId' in event ? event.PhysicalResourceId : undefined;
  const body = JSON.stringify({
    Status: status,
    Reason: status === 'FAILED' ? `See CloudWatch log stream: ${context.logStreamName}` : 'OK',
    PhysicalResourceId: physicalResourceId ?? existingId ?? context.logStreamName,
    StackId: event.StackId,
    RequestId: event.RequestId,
    LogicalResourceId: event.LogicalResourceId,
    Data: data,
  });

  const url = new URL(event.ResponseURL);

  return new Promise<void>((resolve, reject) => {
    const req = httpsRequest(
      {
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'PUT',
        headers: {
          'content-type': '',
          'content-length': Buffer.byteLength(body),
        },
      },
      (res) => {
        res.resume();
        res.on('end', resolve);
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
