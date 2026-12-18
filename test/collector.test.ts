import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ScoredJob } from '../src/lib/score.ts';
import { toItem } from '../src/lib/store.ts';
import { MAX_JOBS_PER_RUN, buildMessages, formatJob } from '../src/lib/telegram.ts';

const makeScored = (i: number, overrides: Partial<ScoredJob> = {}): ScoredJob => ({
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
  ...overrides,
});

test('formatJob escapa HTML e incluye puntaje, empresa, motivos y enlace', () => {
  const text = formatJob(makeScored(1, { title: 'Dev <Node> & React', company: 'A&B' }));
  assert.match(text, /^<b>\[80\] Dev &lt;Node&gt; &amp; React<\/b>\nA&amp;B\n/);
  assert.match(text, /Por qué: Stack: NestJS \(\+10\) \| 100% remota \(\+20\)/);
  assert.match(text, /<a href="https:\/\/www\.getonbrd\.com\/jobs\/oferta-1">Ver oferta en Get on Board<\/a>$/);
});

test('buildMessages agrupa en un mensaje y limita las ofertas por ejecución', () => {
  assert.deepEqual(buildMessages([makeScored(1)]).length, 1);
  assert.match(buildMessages([makeScored(1)])[0], /^Radar de empleo: 1 oferta nueva/);

  const many = Array.from({ length: 35 }, (_, i) => makeScored(i));
  const messages = buildMessages(many);
  const all = messages.join('\n');
  assert.equal((all.match(/Ver oferta en Get on Board/g) ?? []).length, MAX_JOBS_PER_RUN);
  assert.match(all, /Y 25 ofertas más con puntaje alto en el panel\./);
  assert.ok(messages.every((m) => m.length <= 4096));
});

test('buildMessages parte en varios mensajes si superan el límite de Telegram', () => {
  const long = Array.from({ length: 5 }, (_, i) => makeScored(i, { reasons: ['x'.repeat(1500)] }));
  const messages = buildMessages(long);
  assert.ok(messages.length > 1);
  assert.ok(messages.every((m) => m.length <= 4096));
});

test('toItem guarda la oferta sin el texto completo y con TTL de 30 días', () => {
  const now = new Date('2026-12-18T00:00:00.000Z');
  const item = toItem(makeScored(1), now);
  assert.equal(item.pk, 'JOB');
  assert.equal(item.sk, 'oferta-1');
  assert.equal('text' in item, false);
  assert.equal(item.firstSeenAt, now.toISOString());
  assert.equal(item.expiresAt - now.getTime() / 1000, 30 * 24 * 60 * 60);
});
