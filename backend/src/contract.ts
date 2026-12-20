// Contrato HTTP de la API. El panel React importa estos tipos (solo tipos, sin código) para que backend y frontend no se desincronicen.
import type { PublicJob } from './lib/normalize.ts';
import type { Profile, ScoredJob, Skill } from './lib/score.ts';

export type { Profile, PublicJob, Skill };

// Lo que ve el panel de cada oferta: todo menos el texto completo, que solo sirve para puntuar.
export type PanelJob = Omit<ScoredJob, 'text'>;

export type JobsResponse = {
  updatedAt: string | null;
  stale: boolean;
  source: { name: string; url: string };
  jobs: PanelJob[];
};

export type SettingsResponse = { profile: Profile; categories: Record<string, string> };

export type SaveSettingsResponse = { profile: Profile; refreshing: true };

export type ErrorResponse = { errors: string[] };

// Archivo estático data/jobs.json que publica el collector en el bucket del panel. Lo usan los visitantes
// para puntuar las ofertas contra su propio perfil en el navegador.
export type PublicJobsFile = { updatedAt: string; source: { name: string; url: string }; jobs: PublicJob[] };
