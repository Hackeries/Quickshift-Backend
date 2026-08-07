import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import configuration, { AppConfig, RateLimitConfig, RedisConfig } from './config/configuration';
import { envValidationSchema } from './config/env.validation';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { IdempotencyModule } from './common/idempotency/idempotency.module';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { HealthModule } from './health/health.module';
import { SystemModule } from './system/system.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { AdminModule } from './admin/admin.module';
import { CatalogModule } from './catalog/catalog.module';
import { PricingModule } from './pricing/pricing.module';
import { BookingModule } from './booking/booking.module';
import { DispatchModule } from './dispatch/dispatch.module';
import { SettlementModule } from './settlement/settlement.module';
import { ClaimsModule } from './claims/claims.module';
import { ComplianceModule } from './compliance/compliance.module';
import { QuotationModule } from './quotation/quotation.module';
import { RatingsModule } from './ratings/ratings.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SupportModule } from './support/support.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { KycModule } from './kyc/kyc.module';
import { PaymentsModule } from './payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: false },
    }),

    // Structured JSON logging with request-id correlation and PII redaction.
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const app = config.getOrThrow<AppConfig>('app');
        const isProd = app.env === 'production';
        return {
          pinoHttp: {
            level: app.logLevel,
            // Reuse an inbound X-Request-Id or generate one; echo it on the response so
            // logs, the error envelope, and the client all agree on the id.
            genReqId: (req: IncomingMessage, res: ServerResponse) => {
              const existing = req.headers['x-request-id'];
              const id = (Array.isArray(existing) ? existing[0] : existing) || randomUUID();
              res.setHeader('X-Request-Id', id);
              return id;
            },
            autoLogging: true,
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'req.body.otp',
                'req.body.password',
                'req.body.phone',
                'res.headers["set-cookie"]',
              ],
              remove: true,
            },
            transport: isProd
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: { singleLine: true, translateTime: 'SYS:standard' },
                },
          },
        };
      },
    }),

    // Redis-backed rate limiting so limits hold across multiple app instances.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const rl = config.getOrThrow<RateLimitConfig>('rateLimit');
        const redis = config.getOrThrow<RedisConfig>('redis');
        return {
          throttlers: [{ ttl: rl.ttlSeconds * 1000, limit: rl.max }],
          storage: new ThrottlerStorageRedisService({
            host: redis.host,
            port: redis.port,
            password: redis.password,
            lazyConnect: true,
            maxRetriesPerRequest: 2,
          }),
        };
      },
    }),

    RedisModule,
    DatabaseModule,
    IdempotencyModule,
    AuditModule,
    AuthModule,
    AdminModule,
    CatalogModule,
    PricingModule,
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    BookingModule,
    DispatchModule,
    ComplianceModule,
    SettlementModule,
    ClaimsModule,
    QuotationModule,
    RatingsModule,
    NotificationsModule,
    SupportModule,
    AnalyticsModule,
    KycModule,
    PaymentsModule,
    HealthModule,
    SystemModule,
  ],
  providers: [
    // Global rate-limit guard (per-route overrides come with the OTP endpoints in M2).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
