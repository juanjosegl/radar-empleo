import { Inject, Injectable } from '@nestjs/common';
import { ALL_CATEGORIES } from '../../../lib/getonbrd.ts';
import type { Profile } from '../../../lib/score.ts';
import type { SaveSettingsResponse, SettingsResponse } from '../../../contract.ts';
import { CollectorService, StoreService } from '../common/aws.module.ts';
import { JobsService } from '../jobs/jobs.service.ts';

@Injectable()
export class SettingsService {
  constructor(
    @Inject(StoreService) private readonly store: StoreService,
    @Inject(CollectorService) private readonly collector: CollectorService,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}

  async get(): Promise<SettingsResponse> {
    return { profile: await this.store.getProfile(), categories: ALL_CATEGORIES };
  }

  async save(profile: Profile): Promise<SaveSettingsResponse> {
    await this.store.saveProfile(profile);
    // Vuelve a puntuar con el perfil nuevo sin esperar las 2 horas del Scheduler.
    // shortcut: dos guardados seguidos lanzan collectors en paralelo y podrían repetir un aviso de Telegram; el panel bloquea el botón mientras tanto. Si llega a pasar, usar un candado en DynamoDB.
    await this.collector.trigger();
    this.jobs.invalidate();
    return { profile, refreshing: true };
  }
}
