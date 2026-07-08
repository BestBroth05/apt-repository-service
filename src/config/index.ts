import { AppError } from '../shared/errors/app-error';
import type { LogLevel } from '../shared/logging/logger';

export type Environment = 'dev' | 'staging' | 'prod';

export interface AppConfig {
  readonly environment: Environment;
  readonly projectName: string;
  readonly logLevel: LogLevel;
  readonly region: string;
}

function readEnv(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  if (!cached) {
    cached = {
      environment: readEnv('ENVIRONMENT', 'dev') as Environment,
      projectName: readEnv('PROJECT_NAME', 'apt-repository-service'),
      logLevel: readEnv('LOG_LEVEL', 'info') as LogLevel,
      region: readEnv('AWS_REGION', 'us-east-1'),
    };
  }
  return cached;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new AppError(
      `Missing required environment variable: ${name}`,
      500,
      'CONFIGURATION_ERROR',
    );
  }
  return value;
}

function requireEnvNumber(name: string): number {
  const raw = requireEnv(name);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new AppError(
      `Environment variable ${name} must be numeric, received "${raw}"`,
      500,
      'CONFIGURATION_ERROR',
    );
  }
  return parsed;
}

/** Name of the private S3 bucket hosting the APT repository. */
export function getRepoBucket(): string {
  return requireEnv('REPO_BUCKET');
}

/** TTL (seconds) for presigned upload URLs returned by POST /repository/upload. */
export function getUploadUrlTtlSeconds(): number {
  return requireEnvNumber('UPLOAD_URL_TTL');
}

/** CloudFront distribution ID used when activating a repository. */
export function getDistributionId(): string {
  return requireEnv('DISTRIBUTION_ID');
}
