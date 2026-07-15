export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogContext = Record<string, unknown>;

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function resolveLevel(): LogLevel {
  const configured = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  return configured in LEVEL_PRIORITY ? (configured as LogLevel) : 'info';
}

/**
 * Minimal zero-dependency structured logger. Emits single-line JSON so entries can
 * be queried with CloudWatch Logs Insights. If richer tracing/metrics correlation
 * is required later, swap this for AWS Lambda Powertools (see docs/adr/0004).
 */
export class Logger {
  private readonly minPriority: number;

  constructor(
    private readonly bindings: LogContext = {},
    level: LogLevel = resolveLevel(),
  ) {
    this.minPriority = LEVEL_PRIORITY[level];
  }

  child(bindings: LogContext): Logger {
    return new Logger({ ...this.bindings, ...bindings });
  }

  debug(message: string, context?: LogContext): void {
    this.emit('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.emit('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.emit('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.emit('error', message, context);
  }

  private emit(level: LogLevel, message: string, context?: LogContext): void {
    if (LEVEL_PRIORITY[level] < this.minPriority) {
      return;
    }
    const entry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      ...this.bindings,
      ...context,
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  }
}

export const logger = new Logger();
