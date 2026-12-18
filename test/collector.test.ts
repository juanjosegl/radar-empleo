import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot, seenItem } from '../src/lib/store.ts';
import { MAX_JOBS_PER_RUN, buildMessages, formatJob } from '../src/lib/telegram.ts';
import { makeScored } from './helpers.ts';

test('formatJob escapa HTML e incluye puntaje, empresa, motivos y enlace', () => {
  const text = formatJob(makeScored(1, { title: 'Dev <Node> & React', company: 'A&B' }));
  assert.match(text, /^<b>\[80\] Dev &lt;Node&gt; &amp; React<\/b>\nA&amp;B\n/);
  assert.match(text, /Por qué: Stack: NestJS \(\+10\) \| 100% remota \(\+20\)/);
  assert.match(text, /<a href="https:\/\/www\.getonbrd\.com\/jobs\/oferta-1">Ver oferta en Get on Board<\/a>$/);
});

test('buildMessages agrupa en un mensaje, limita las ofertas y enlaza al panel', () => {
  assert.equal(buildMessages([makeScored(1)]).length, 1);
  assert.match(buildMessages([makeScored(1)])[0], /^Radar de empleo: 1 oferta nueva/);

  const many = Array.from({ length: 35 }, (_, i) => makeScored(i));
  const all = buildMessages(many, 'https://juanjosegl.github.io/radar-empleo/').join('\n');
  assert.equal((all.match(/Ver oferta en Get on Board/g) ?? []).length, MAX_JOBS_PER_RUN);
  assert.match(all, /Y 25 ofertas más con puntaje alto en <a href="https:\/\/juanjosegl\.github\.io\/radar-empleo\/">el panel<\/a>\./);
  assert.match(buildMessages(many).join('\n'), /Y 25 ofertas más con puntaje alto\.$/);
});

test('buildMessages parte en varios mensajes si superan el límite de Telegram', () => {
  const long = Array.from({ length: 5 }, (_, i) => makeScored(i, { reasons: ['x'.repeat(1500)] }));
  const messages = buildMessages(long);
  assert.ok(messages.length > 1);
  assert.ok(messages.every((m) => m.length <= 4096));
});

test('seenItem marca la oferta con TTL de 30 días', () => {
  const now = new Date('2026-12-18T00:00:00.000Z');
  const item = seenItem('oferta-1', now);
  assert.deepEqual(Object.keys(item), ['pk', 'sk', 'firstSeenAt', 'expiresAt']);
  assert.equal(item.sk, 'oferta-1');
  assert.equal(item.expiresAt - now.getTime() / 1000, 30 * 24 * 60 * 60);
});

test('buildSnapshot quita el texto, descarta puntaje 0, ordena y respeta el tamaño máximo', () => {
  const now = new Date('2026-12-18T00:00:00.000Z');
  const snapshot = buildSnapshot([makeScored(1, { score: 40 }), makeScored(2, { score: 0 }), makeScored(3, { score: 90 })], now);
  assert.equal(snapshot.updatedAt, now.toISOString());
  assert.deepEqual(snapshot.jobs.map((j) => j.id), ['oferta-3', 'oferta-1']);
  assert.equal('text' in snapshot.jobs[0], false);

  const huge = Array.from({ length: 2000 }, (_, i) => makeScored(i, { score: 1 + (i % 100), reasons: ['x'.repeat(300)] }));
  const trimmed = buildSnapshot(huge, now);
  assert.ok(Buffer.byteLength(JSON.stringify(trimmed.jobs)) <= 350_000);
  assert.ok(trimmed.jobs.length < huge.length);
  assert.equal(trimmed.jobs[0].score, 100);
});
