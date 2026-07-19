import pino from 'pino';
import { config } from './index';

const redactionConfig = {
  paths: [
    'password',
    'passwordHash',
    'token',
    'accessToken',
    'refreshToken',
    'authorization',
    'pickupCode',
    'gatewayRef',
  ],
  censor: '[REDACTED]',
};

export const logger = pino({
  level: config.nodeEnv === 'test' ? 'silent' : 'info',
  redact: redactionConfig,
  transport:
    config.nodeEnv !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
});