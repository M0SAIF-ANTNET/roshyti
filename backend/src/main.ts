import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { appConfig, isProduction } from './config/env';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Roshyti');
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  app.enableShutdownHooks();

  if (isProduction() && appConfig.jwtAccessSecret.startsWith('dev-only')) {
    logger.warn('JWT secrets are still the development defaults. Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET.');
  }

  await app.listen(appConfig.port, '0.0.0.0');
  logger.log(`Roshyti API listening on http://localhost:${appConfig.port}/${appConfig.apiPrefix}`);
  logger.log(`Swagger UI: http://localhost:${appConfig.port}/${appConfig.apiPrefix}/docs`);
}

void bootstrap();
