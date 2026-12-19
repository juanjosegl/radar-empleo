import { type INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AwsModule } from './common/aws.module.ts';
import { ErrorsFilter } from './common/errors.filter.ts';
import { JobsModule } from './jobs/jobs.module.ts';
import { SettingsModule } from './settings/settings.module.ts';

@Module({ imports: [AwsModule, JobsModule, SettingsModule] })
export class AppModule {}

// Configuración común a Lambda y a las pruebas e2e. CORS y autenticación los resuelve API Gateway.
export function configureApp(app: INestApplication) {
  const express = app as NestExpressApplication;
  express.disable('x-powered-by');
  express.useBodyParser('json', { limit: '50kb' });
  app.useGlobalFilters(new ErrorsFilter());
  return app;
}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, logger: ['error', 'warn'] });
  return configureApp(app).init();
}
