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

/**
 * Loads and caches configuration from environment variables injected by the SAM
 * template (see template.yaml -> Globals.Function.Environment.Variables).
 * Centralising access here keeps the rest of the codebase free of scattered
 * process.env reads and makes configuration easy to test and evolve.
 */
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
