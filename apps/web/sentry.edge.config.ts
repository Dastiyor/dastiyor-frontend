import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from './lib/sentry-options';

Sentry.init({
    ...sentryOptions,
    dsn: process.env.SENTRY_DSN,
    enabled: !!process.env.SENTRY_DSN,
    // Most routes catch their errors, log them with console.error and answer 500.
    integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
});
