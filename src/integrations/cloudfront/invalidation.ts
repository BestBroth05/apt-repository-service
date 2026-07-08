import { CloudFrontClient, CreateInvalidationCommand } from '@aws-sdk/client-cloudfront';

const client = new CloudFrontClient({});

export interface CreateInvalidationParams {
  readonly distributionId: string;
  readonly paths: readonly string[];
}

/** Creates a CloudFront cache invalidation for the given paths. */
export async function createInvalidation(params: CreateInvalidationParams): Promise<string> {
  const res = await client.send(
    new CreateInvalidationCommand({
      DistributionId: params.distributionId,
      InvalidationBatch: {
        CallerReference: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        Paths: {
          Quantity: params.paths.length,
          Items: [...params.paths],
        },
      },
    }),
  );

  const id = res.Invalidation?.Id;
  if (!id) {
    throw new Error('CloudFront invalidation response did not include an Id');
  }
  return id;
}
