// Simple structured logger.
// Outputs JSON in production (parseable by CloudWatch) and text locally.

const isProduction = process.env.NODE_ENV === 'production';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

function log(level: LogLevel, message: string, data?: Record<string, unknown>) {
  const entry = { level, message, timestamp: new Date().toISOString(), ...data };

  if (isProduction) {
    // JSON output for CloudWatch / log aggregators
    const output = level === 'error' ? console.error : console.log;
    output(JSON.stringify(entry));
  } else {
    // Readable text output for local development
    const prefix = `[${level.toUpperCase()}]`;
    if (data && Object.keys(data).length > 0) {
      console[level === 'error' ? 'error' : 'log'](prefix, message, data);
    } else {
      console[level === 'error' ? 'error' : 'log'](prefix, message);
    }
  }
}

export const logger = {
  debug: (message: string, data?: Record<string, unknown>) => log('debug', message, data),
  info: (message: string, data?: Record<string, unknown>) => log('info', message, data),
  warn: (message: string, data?: Record<string, unknown>) => log('warn', message, data),
  error: (message: string, data?: Record<string, unknown>) => log('error', message, data),
};
