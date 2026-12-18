import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Job } from '../src/lib/normalize.ts';
import { DEFAULT_PROFILE, scoreJob, type Profile } from '../src/lib/score.ts';

const NOTIFY_THRESHOLD = DEFAULT_PROFILE.threshold;

const makeJob = (overrides: Partial<Job> = {}): Job => ({
  id: 'oferta',
  source: 'getonbrd',
  title: 'Desarrollador Backend',
  company: 'Acme',
  url: 'https://www.getonbrd.com/jobs/oferta',
  modality: 'fully_remote',
  countries: ['Remote'],
  lang: 'es',
  publishedAt: '2026-12-18T00:00:00.000Z',
  minSalary: null,
  maxSalary: null,
  text: '',
  ...overrides,
});

test('oferta remota, en español y con mi stack supera el umbral', () => {
  const { score, reasons } = scoreJob(makeJob({ title: 'Desarrollador NestJS', text: 'Desarrollador NestJS con PostgreSQL y React' }));
  assert.ok(score >= NOTIFY_THRESHOLD, `puntaje ${score}`);
  assert.ok(reasons.includes('Stack: NestJS, React, PostgreSQL (+30)'));
  assert.ok(reasons.includes('100% remota (+20)'));
  assert.ok(reasons.includes('Publicada en español (+15)'));
});

test('oferta híbrida fuera de Colombia queda por debajo del umbral aunque tenga el stack', () => {
  const job = makeJob({ modality: 'hybrid', countries: ['Chile'], title: 'Full Stack', text: 'NestJS React Vue Laravel TypeScript Node' });
  const { score, reasons } = scoreJob(job);
  assert.ok(score < NOTIFY_THRESHOLD, `puntaje ${score}`);
  assert.ok(reasons.includes('Presencial o híbrida en Chile (-30)'));
});

test('presencial en Colombia suma', () => {
  const { reasons } = scoreJob(makeJob({ modality: 'no_remote', countries: ['Colombia'] }));
  assert.ok(reasons.includes('Presencial o híbrida en Colombia (+10)'));
});

test('remota dentro de un país suma más si menciona LATAM', () => {
  const base = scoreJob(makeJob({ modality: 'remote_local', text: 'Trabajo remoto' }));
  const latam = scoreJob(makeJob({ modality: 'remote_local', text: 'Remoto para Latinoamérica' }));
  assert.equal(latam.score - base.score, 10);
});

test('penaliza inglés B2 o superior en español y en inglés', () => {
  const casos = [
    'Inglés avanzado (B2 o superior)',
    'Nivel C1 de inglés',
    'Inglés intermedio-avanzado',
    'Fluent English required',
    'English level: upper-intermediate',
    'Advanced English',
  ];
  for (const text of casos) {
    assert.ok(scoreJob(makeJob({ text })).reasons.includes('Pide inglés B2 o superior (-25)'), text);
  }
});

test('no penaliza inglés intermedio ni deseable', () => {
  for (const text of ['Inglés intermedio', 'Inglés deseable, no excluyente', 'Experiencia B2B en ventas']) {
    assert.ok(!scoreJob(makeJob({ text })).reasons.some((r) => r.startsWith('Pide inglés')), text);
  }
});

test('Java no coincide con JavaScript, ni IA dentro de otras palabras', () => {
  const { reasons } = scoreJob(makeJob({ text: 'JavaScript, historia, media, vía' }));
  assert.ok(!reasons.some((r) => r.startsWith('Stack:')), reasons.join(' | '));
  assert.ok(scoreJob(makeJob({ text: 'Java y Spring' })).reasons.includes('Stack: Java (+5)'));
  assert.ok(scoreJob(makeJob({ text: 'Agentes de IA' })).reasons.includes('Stack: IA (+5)'));
});

test('oferta en inglés resta y el puntaje nunca baja de 0 ni pasa de 100', () => {
  const mala = scoreJob(makeJob({ lang: 'en', modality: 'no_remote', countries: ['United Kingdom'], text: 'Fluent English' }));
  assert.equal(mala.score, 0);
  const ideal = scoreJob(makeJob({
    title: 'Full Stack NestJS',
    modality: 'fully_remote',
    text: 'NestJS Laravel Vue React Next.js TypeScript Node PostgreSQL Playwright n8n',
  }));
  assert.equal(ideal.score, 95);
  assert.ok(ideal.score <= 100);
});

test('el perfil define habilidades, pesos negativos y palabras clave con símbolos', () => {
  const profile: Profile = {
    ...DEFAULT_PROFILE,
    skills: [
      { name: 'C++', keywords: ['c++'], points: 10 },
      { name: '.NET', keywords: ['.net'], points: 10 },
      { name: 'PHP', keywords: ['php'], points: -10 },
    ],
  };
  const res = scoreJob(makeJob({ text: 'Buscamos C++ y .NET, nada de PHP' }), profile);
  assert.deepEqual(res.skills, ['C++', '.NET', 'PHP']);
  assert.ok(res.reasons.includes('Stack: C++, .NET, PHP (+10)'));
  // una palabra clave con caracteres especiales no rompe ni amplía la búsqueda
  assert.deepEqual(scoreJob(makeJob({ text: 'cxx' }), { ...profile, skills: [{ name: 'X', keywords: ['c.x'], points: 5 }] }).skills, []);
});

test('el perfil decide si se penaliza el inglés y en qué países se acepta presencialidad', () => {
  const job = makeJob({ modality: 'hybrid', countries: ['Chile'], text: 'Inglés avanzado' });
  const base = scoreJob(job);
  const custom = scoreJob(job, { ...DEFAULT_PROFILE, penalizeAdvancedEnglish: false, onsiteCountries: ['Chile'] });
  assert.ok(base.reasons.includes('Pide inglés B2 o superior (-25)'));
  assert.ok(!custom.reasons.some((r) => r.startsWith('Pide inglés')));
  assert.ok(custom.reasons.includes('Presencial o híbrida en Chile (+10)'));
});
