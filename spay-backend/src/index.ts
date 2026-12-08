import { createApp } from './app';
import { connectDB } from './db/connection';
import { env } from './config/env';
import { logger } from './utils/logger';
import { startScheduler, stopScheduler } from './services/scheduler.service';

/**
 * Warns (never stops the server) when production runs on settings that make
 * the admin login easy to attack. Read in the Elastic Beanstalk logs.
 */
function warnWeakSecurityConfig() {
  if (!env.IS_PROD) return;
  const warn = (msg: string) => logger.warn(`[security] ${msg}`);
  if (env.JWT_SECRET.length < 32) warn('JWT_SECRET is shorter than 32 characters — use a long random value.');
  const local = env.ADMIN_EMAIL.split('@')[0]?.toLowerCase() ?? '';
  if (['admin', 'administrator', 'info', 'hello', 'support', 'contact', 'cms', 'root', 'owner'].includes(local)) {
    warn(`ADMIN_EMAIL "${env.ADMIN_EMAIL}" is easy to guess — run \`npm run create-admin\` for a random one.`);
  }
  if (/^\d+d$/.test(env.JWT_EXPIRES_IN) && Number.parseInt(env.JWT_EXPIRES_IN, 10) > 1) {
    warn(`JWT_EXPIRES_IN is ${env.JWT_EXPIRES_IN} — a stolen login stays valid that long; 12h is safer.`);
  }
}

function bootstrap() {
  warnWeakSecurityConfig();
  // Fire DB connection in parallel — non-blocking. Routes that need it
  // will return a clear error if it didn't connect.
  connectDB().then((m) => {
    if (m) startScheduler(); // only start polling once Mongo is reachable
  });

  const app = createApp();

  const server = app.listen(env.PORT, () => {
    logger.info(`[server] Spay backend running at http://localhost:${env.PORT}`);
    logger.info(`[server] CORS allowed: ${env.CMS_ORIGIN}, ${env.WEBSITE_ORIGIN}`);
  });

  const shutdown = (signal: string) => {
    logger.warn(`[shutdown] received ${signal}, closing…`);
    stopScheduler();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => logger.error('[unhandled]', reason));
}

bootstrap();
