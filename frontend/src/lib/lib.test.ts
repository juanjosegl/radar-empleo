import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../../../backend/src/lib/score.ts';
import { job } from '../test/fixtures.ts';
import { applyFilters, computeStats, DEFAULT_FILTERS, radarBlips } from './jobs.ts';
import { fromForm, toForm } from './profile.ts';
import { parseReason } from './reasons.ts';

const jobs = [
  job(1, { score: 95, skills: ['NestJS', 'React'], publishedAt: '2026-12-18T00:00:00Z' }),
  job(2, { score: 70, modality: 'hybrid', skills: ['React'], publishedAt: '2026-12-01T00:00:00Z', company: 'Globex' }),
  job(3, { score: 40, skills: [] }),
];
const now = Date.parse('2026-12-19T00:00:00Z');

describe('applyFilters', () => {
  it('filtra por puntaje, fecha, modalidad, tecnologías y texto', () => {
    expect(applyFilters(jobs, DEFAULT_FILTERS, now).map((j) => j.id)).toEqual(['oferta-1', 'oferta-2']);
    expect(applyFilters(jobs, { ...DEFAULT_FILTERS, days: 7 }, now).map((j) => j.id)).toEqual(['oferta-1']);
    expect(applyFilters(jobs, { ...DEFAULT_FILTERS, modalities: ['hybrid'] }, now).map((j) => j.id)).toEqual(['oferta-2']);
    expect(applyFilters(jobs, { ...DEFAULT_FILTERS, skills: ['NestJS', 'React'] }, now).map((j) => j.id)).toEqual(['oferta-1']);
    expect(applyFilters(jobs, { ...DEFAULT_FILTERS, q: 'globex' }, now).map((j) => j.id)).toEqual(['oferta-2']);
  });

  it('ordena por puntaje o por fecha', () => {
    const byDate = applyFilters(jobs, { ...DEFAULT_FILTERS, minScore: 0, sort: 'date' }, now);
    expect(byDate.map((j) => j.id)).toEqual(['oferta-1', 'oferta-3', 'oferta-2']);
  });
});

describe('computeStats', () => {
  it('resume total, umbral, media y porcentaje remoto', () => {
    expect(computeStats(jobs, 60)).toEqual({ total: 3, aboveThreshold: 2, average: 68, remoteShare: 67 });
    expect(computeStats([], 60).total).toBe(0);
  });
});

describe('radarBlips', () => {
  it('ubica las mejores ofertas más cerca del centro y dentro del círculo', () => {
    const [best, , worst] = radarBlips(jobs);
    const dist = (b: { x: number; y: number }) => Math.hypot(b.x - 50, b.y - 50);
    expect(dist(best)).toBeLessThan(dist(worst));
    for (const b of radarBlips(jobs)) expect(dist(b)).toBeLessThanOrEqual(50);
  });
});

describe('parseReason', () => {
  it('separa los puntos y reconoce el motivo para traducirlo', () => {
    expect(parseReason('Stack: NestJS, React (+20)')).toEqual({
      key: 'reason.stack',
      vars: { skills: 'NestJS, React' },
      raw: 'Stack: NestJS, React',
      points: 20,
    });
    expect(parseReason('Presencial o híbrida en Chile (-30)')).toMatchObject({ key: 'reason.onsite', vars: { places: 'Chile' }, points: -30 });
    expect(parseReason('Algo nuevo')).toEqual({ vars: {}, raw: 'Algo nuevo', points: null });
  });
});

describe('formulario de perfil', () => {
  it('ida y vuelta sin perder datos y limpiando las listas', () => {
    expect(fromForm(toForm(DEFAULT_PROFILE))).toEqual(DEFAULT_PROFILE);
    const form = { ...toForm(DEFAULT_PROFILE), onsiteCountries: ' Colombia , , Chile ' };
    expect(fromForm(form).onsiteCountries).toEqual(['Colombia', 'Chile']);
  });
});
