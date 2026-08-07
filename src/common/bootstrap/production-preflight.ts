import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';

/**
 * Fail-fast production safety checks. These refuse to let the app boot in an unsafe
 * configuration — the cheapest possible defence against the worst incidents (dev login in
 * production, default secrets, wildcard CORS). Runs only when NODE_ENV=production.
 */
export function assertProductionSafety(config: ConfigService): void {
  const logger = new Logger('ProductionPreflight');
  if (process.env.NODE_ENV !== 'production') return;

  const failures: string[] = [];

  // 1. The dev identity stub must never be active in production.
  const identityProvider = config.get<string>('auth.identityProvider');
  if (identityProvider !== 'firebase') {
    failures.push(
      `AUTH_IDENTITY_PROVIDER is "${identityProvider}" — production must use "firebase" (the dev stub allows logging in as anyone).`,
    );
  }

  // 2. JWT secrets must be set and non-trivial.
  const secrets: Array<[string, string | undefined]> = [
    ['JWT access (app)', process.env.JWT_APP_ACCESS_SECRET],
    ['JWT refresh (app)', process.env.JWT_APP_REFRESH_SECRET],
    ['JWT access (admin)', process.env.JWT_ACCESS_SECRET],
    ['JWT refresh (admin)', process.env.JWT_REFRESH_SECRET],
  ];
  for (const [label, value] of secrets) {
    if (!value || value.length < 32 || /change|secret|example|dev|test/i.test(value)) {
      failures.push(
        `${label} secret is missing, too short, or a placeholder — set a strong 32+ char random value.`,
      );
    }
  }

  // 2b. Live payments must have a webhook secret.
  if (config.get<string>('payments.mode') === 'live' && !process.env.PAYMENTS_WEBHOOK_SECRET) {
    failures.push(
      'PAYMENTS_MODE is "live" but PAYMENTS_WEBHOOK_SECRET is unset — webhook signatures cannot be verified.',
    );
  }

  // 3. CORS must not be a wildcard in production.
  const cors = config.get<string[]>('app.corsOrigins') ?? [];
  if (cors.includes('*')) {
    failures.push('CORS_ORIGINS is "*" — set explicit app origins in production.');
  }

  // 4. The bootstrap admin password must have been changed.
  if (
    process.env.BOOTSTRAP_ADMIN_PASSWORD &&
    /ChangeMe|Bootstrap|password/i.test(process.env.BOOTSTRAP_ADMIN_PASSWORD)
  ) {
    failures.push('BOOTSTRAP_ADMIN_PASSWORD is still the default placeholder — rotate it.');
  }

  if (failures.length > 0) {
    logger.error('Refusing to start: unsafe production configuration.');
    for (const f of failures) logger.error(`  • ${f}`);
    throw new Error(
      `Production preflight failed with ${failures.length} issue(s). See logs above.`,
    );
  }
  logger.log('Production preflight checks passed.');
}
