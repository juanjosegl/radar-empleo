import type { ScoredJob } from '../src/lib/score.ts';

export const makeScored = (i: number, overrides: Partial<ScoredJob> = {}): ScoredJob => ({
  id: `oferta-${i}`,
  source: 'getonbrd',
  title: `Desarrollador ${i}`,
  company: 'Acme',
  url: `https://www.getonbrd.com/jobs/oferta-${i}`,
  modality: 'fully_remote',
  countries: ['Remote'],
  lang: 'es',
  publishedAt: '2026-12-18T00:00:00.000Z',
  minSalary: null,
  maxSalary: null,
  text: 'texto largo de la oferta',
  score: 80,
  reasons: ['Stack: NestJS (+10)', '100% remota (+20)'],
  skills: ['NestJS'],
  ...overrides,
});
