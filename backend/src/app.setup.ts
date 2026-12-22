import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { appConfig, isProduction } from './config/env';

/**
 * One place that configures the HTTP app, shared by main.ts and the e2e suite so
 * tests exercise the same middleware, pipes and filter the real server uses.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(appConfig.apiPrefix);

  // Behind a hosting proxy (Vercel, Render, any load balancer) every request
  // arrives from the proxy's address unless one hop is trusted. Without this the
  // rate limiter keys every visitor to the same bucket, so one busy client
  // throttles everybody.
  const adapter = app.getHttpAdapter();
  if (adapter.getType() === 'express') {
    adapter.getInstance().set('trust proxy', 1);
  }
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: isProduction() ? undefined : false,
    }),
  );
  app.enableCors({
    origin: appConfig.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Roshyti API (روشيتي)')
    .setDescription(
      [
        'روشيتي (Roshyti) - prescription fulfillment optimization platform for Egypt.',
        '',
        'Money is returned as decimal strings in EGP. Every demo pharmacy, medicine and inventory row is simulated.',
        '',
        'Demo accounts (seeded): patient@roshyti.demo, pharmacy@roshyti.demo, admin@roshyti.demo - password Roshyti@1234.',
      ].join('\n'),
    )
    .setVersion('1.0.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${appConfig.apiPrefix}/docs`, app, document, {
    swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha' },
  });
}
