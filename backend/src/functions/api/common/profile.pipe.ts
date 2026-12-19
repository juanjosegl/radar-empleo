import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import type { Profile } from '../../../lib/score.ts';
import { validateProfile } from '../../../lib/validate.ts';

// Reutiliza el validador del dominio: reconstruye el perfil y descarta campos desconocidos.
@Injectable()
export class ProfilePipe implements PipeTransform<unknown, Profile> {
  transform(value: unknown): Profile {
    const result = validateProfile(value);
    if ('errors' in result) throw new BadRequestException({ errors: result.errors });
    return result.profile;
  }
}
