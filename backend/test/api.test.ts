import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterJobs } from '../src/functions/api/index.ts';
import { DEFAULT_PROFILE } from '../src/lib/score.ts';
import { buildSnapshot } from '../src/lib/store.ts';
import { validateProfile } from '../src/lib/validate.ts';
import { makeScored } from './helpers.ts';

const now = new Date('2026-12-18T12:00:00.000Z');
const snapshot = buildSnapshot(
  [
    makeScored(1, { score: 90, publishedAt: '2026-12-17T00:00:00.000Z' }),
    makeScored(2, { score: 50, publishedAt: '2026-12-01T00:00:00.000Z' }),
  ],
  new Date('2026-12-18T10:00:00.000Z'),
);

test('filterJobs filtra por puntaje mínimo y fecha de publicación', () => {
  const all = filterJobs(snapshot, {}, now);
  assert.ok(!('error' in all));
  assert.equal(all.jobs.length, 2);
  assert.equal(all.source.name, 'Get on Board');
  const filtered = filterJobs(snapshot, { minScore: '60', since: '2026-12-10' }, now);
  assert.ok(!('error' in filtered));
  assert.deepEqual(filtered.jobs.map((j) => j.id), ['oferta-1']);
});

test('filterJobs rechaza parámetros inválidos', () => {
  assert.ok('error' in filterJobs(snapshot, { minScore: 'abc' }, now));
  assert.ok('error' in filterJobs(snapshot, { minScore: '101' }, now));
  assert.ok('error' in filterJobs(snapshot, { since: 'ayer' }, now));
});

test('filterJobs no muestra datos con más de 24 horas sin refrescar', () => {
  const later = new Date('2026-12-19T11:00:00.000Z');
  const res = filterJobs(snapshot, {}, later);
  assert.ok(!('error' in res));
  assert.equal(res.stale, true);
  assert.equal(res.jobs.length, 0);
  const empty = filterJobs(undefined, {}, now);
  assert.ok(!('error' in empty));
  assert.deepEqual(empty.jobs, []);
});

test('validateProfile acepta el perfil por defecto y descarta campos desconocidos', () => {
  const res = validateProfile({ ...DEFAULT_PROFILE, admin: true });
  assert.ok('profile' in res);
  assert.deepEqual(res.profile, DEFAULT_PROFILE);
});

test('validateProfile normaliza palabras clave y quita duplicados', () => {
  const res = validateProfile({ ...DEFAULT_PROFILE, skills: [{ name: ' Go ', keywords: [' Go ', 'golang', 'GO'], points: 5 }] });
  assert.ok('profile' in res);
  assert.deepEqual(res.profile.skills, [{ name: 'Go', keywords: ['go', 'golang'], points: 5 }]);
});

test('validateProfile rechaza datos fuera de rango o mal formados', () => {
  const cases: unknown[] = [
    null,
    [],
    { ...DEFAULT_PROFILE, threshold: 150 },
    { ...DEFAULT_PROFILE, threshold: '60' },
    { ...DEFAULT_PROFILE, categories: ['no-existe'] },
    { ...DEFAULT_PROFILE, categories: [] },
    { ...DEFAULT_PROFILE, skills: [{ name: 'X', keywords: [], points: 5 }] },
    { ...DEFAULT_PROFILE, skills: [{ name: 'X', keywords: ['x'], points: 5.5 }] },
    { ...DEFAULT_PROFILE, skills: Array.from({ length: 51 }, () => ({ name: 'X', keywords: ['x'], points: 1 })) },
    { ...DEFAULT_PROFILE, onsiteCountries: 'Colombia' },
    { ...DEFAULT_PROFILE, penalizeAdvancedEnglish: 'si' },
  ];
  for (const input of cases) assert.ok('errors' in validateProfile(input), JSON.stringify(input)?.slice(0, 80));
});
