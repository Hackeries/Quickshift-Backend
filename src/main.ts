import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { AppConfig } from './config/configuration';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { assertProductionSafety } from './common/bootstrap/production-preflight';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  // Route pino as the app logger so framework logs are structured + correlated too.
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const appCfg = config.getOrThrow<AppConfig>('app');

  // --- Refuse to boot in an unsafe production configuration (fail-fast). ---
  assertProductionSafety(config);

  // --- API prefix + URI versioning: everything under /api/v1, /v2 possible later. ---
  app.setGlobalPrefix(appCfg.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // --- Security / transport hygiene ---
  app.use(helmet());
  app.enableCors({
    origin: appCfg.corsOrigins.includes('*') ? true : appCfg.corsOrigins,
    credentials: true,
  });
  // Body-size limit (uploads go via S3 signed URLs, so JSON stays small).
  app.useBodyParser('json', { limit: appCfg.bodyLimit });
  app.useBodyParser('urlencoded', { limit: appCfg.bodyLimit, extended: true });

  // --- Global validation: reject unknown fields, transform payloads (fail closed). ---
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // --- Single error envelope for every failure ---
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableShutdownHooks();

  // --- OpenAPI at /api/docs (contract accretes per milestone; frozen in M13). ---
  const swaggerConfig = new DocumentBuilder()
    .setTitle('QuickShift API')
    .setDescription(
      'Backend API for the QuickShift construction & heavy-material logistics marketplace. ' +
        'Owns all business logic; the Customer, Driver, and Admin apps render what it returns.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${appCfg.apiPrefix}/docs`, app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  await app.listen(appCfg.port);
  const logger = app.get(Logger);
  logger.log(
    `QuickShift backend listening on :${appCfg.port} ` +
      `(prefix /${appCfg.apiPrefix}/v1, docs /${appCfg.apiPrefix}/docs, env ${appCfg.env})`,
  );
}

void bootstrap();
