import { Body, Controller, Get, Header, Inject, Put } from '@nestjs/common';
import type { Profile } from '../../../lib/score.ts';
import { ProfilePipe } from '../common/profile.pipe.ts';
import { SettingsService } from './settings.service.ts';

@Controller('settings')
export class SettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}

  @Get()
  @Header('cache-control', 'no-store')
  get() {
    return this.settings.get();
  }

  // Solo llega aquí con un JWT válido de Cognito: el autorizador de API Gateway lo verifica antes de invocar la Lambda.
  @Put()
  @Header('cache-control', 'no-store')
  save(@Body(ProfilePipe) profile: Profile) {
    return this.settings.save(profile);
  }
}
