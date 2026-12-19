import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module.ts';
import { SettingsController } from './settings.controller.ts';
import { SettingsService } from './settings.service.ts';

@Module({ imports: [JobsModule], controllers: [SettingsController], providers: [SettingsService] })
export class SettingsModule {}
