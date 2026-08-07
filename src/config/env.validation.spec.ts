import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  it('applies safe dev defaults when only NODE_ENV=development is set', () => {
    const { error, value } = envValidationSchema.validate({ NODE_ENV: 'development' });
    expect(error).toBeUndefined();
    expect(value.PORT).toBe(3000);
    expect(value.DB_USERNAME).toBe('quickshift');
    expect(value.DB_NAME).toBe('quickshift');
    expect(value.JWT_ACCESS_SECRET).toBe('dev-access-secret-change-me');
    expect(value.RATE_LIMIT_MAX).toBe(120);
    expect(value.PAYMENTS_PROVIDER).toBe('local');
  });

  it('rejects an invalid NODE_ENV', () => {
    const { error } = envValidationSchema.validate({ NODE_ENV: 'staging' });
    expect(error).toBeDefined();
  });

  it('requires DB + JWT secrets in production', () => {
    const { error } = envValidationSchema.validate(
      { NODE_ENV: 'production' },
      { abortEarly: false },
    );
    expect(error).toBeDefined();
    const message = error!.message;
    expect(message).toMatch(/DB_USERNAME/);
    expect(message).toMatch(/DB_PASSWORD/);
    expect(message).toMatch(/DB_NAME/);
    expect(message).toMatch(/JWT_ACCESS_SECRET/);
    expect(message).toMatch(/JWT_REFRESH_SECRET/);
  });

  it('rejects insecure dev JWT secrets in production even if provided', () => {
    const { error } = envValidationSchema.validate({
      NODE_ENV: 'production',
      DB_USERNAME: 'u',
      DB_PASSWORD: 'p',
      DB_NAME: 'd',
      JWT_ACCESS_SECRET: 'dev-access-secret-change-me',
      JWT_REFRESH_SECRET: 'a-proper-strong-secret-value',
    });
    expect(error).toBeDefined();
  });

  it('accepts a complete, secure production config', () => {
    const { error, value } = envValidationSchema.validate({
      NODE_ENV: 'production',
      DB_USERNAME: 'u',
      DB_PASSWORD: 'p',
      DB_NAME: 'd',
      JWT_ACCESS_SECRET: 'a-proper-strong-access-secret',
      JWT_REFRESH_SECRET: 'a-proper-strong-refresh-secret',
      JWT_APP_ACCESS_SECRET: 'a-proper-strong-app-access-secret',
      JWT_APP_REFRESH_SECRET: 'a-proper-strong-app-refresh-secret',
      BOOTSTRAP_ADMIN_EMAIL: 'admin@quickshift.example',
      BOOTSTRAP_ADMIN_PASSWORD: 'a-strong-bootstrap-pass',
    });
    expect(error).toBeUndefined();
    expect(value.NODE_ENV).toBe('production');
  });

  it('rejects insecure dev app JWT secrets in production', () => {
    const { error } = envValidationSchema.validate({
      NODE_ENV: 'production',
      DB_USERNAME: 'u',
      DB_PASSWORD: 'p',
      DB_NAME: 'd',
      JWT_ACCESS_SECRET: 'a-proper-strong-access-secret',
      JWT_REFRESH_SECRET: 'a-proper-strong-refresh-secret',
      JWT_APP_ACCESS_SECRET: 'dev-app-access-secret-change-me',
      JWT_APP_REFRESH_SECRET: 'a-proper-strong-app-refresh-secret',
      BOOTSTRAP_ADMIN_EMAIL: 'admin@quickshift.example',
      BOOTSTRAP_ADMIN_PASSWORD: 'a-strong-bootstrap-pass',
    });
    expect(error).toBeDefined();
  });
});
