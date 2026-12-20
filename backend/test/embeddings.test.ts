import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S3Client } from '@aws-sdk/client-s3';
import { affinityPoints, decodeVector, encodeVector, MAX_AFFINITY_POINTS, passageText, similarity } from '../src/lib/embeddings.ts';
import { makeScored } from './helpers.ts';

const unit = (i: number) => Array.from({ length: 384 }, (_, d) => (d === i ? 1 : 0));

test('encodeVector y decodeVector conservan la similitud en int8', () => {
  const a = Array.from({ length: 384 }, (_, i) => Math.sin(i) / 14);
  const decoded = decodeVector(encodeVector(a));
  assert.equal(decoded.length, 384);
  const exact = a.reduce((s, x) => s + x * x, 0);
  assert.ok(Math.abs(similarity(decoded, decoded) - exact) < 0.02);
  assert.equal(similarity(decodeVector(encodeVector(unit(0))), decodeVector(encodeVector(unit(1)))), 0);
});

test('affinityPoints da 0 a la mitad menos afín y el máximo al 5 % más afín', () => {
  const cv = decodeVector(encodeVector(unit(0)));
  const vectors: Record<string, string> = {};
  for (let i = 0; i < 100; i++) vectors[`o${i}`] = encodeVector(unit(0).map((x, d) => (d === 0 ? i / 100 : d === 1 ? Math.sqrt(1 - (i / 100) ** 2) : 0)));
  const points = affinityPoints(cv, vectors);
  assert.equal(points.get('o10'), 0);
  assert.equal(points.get('o50'), 0);
  assert.equal(points.get('o99'), MAX_AFFINITY_POINTS);
  assert.ok(points.get('o75')! > 0 && points.get('o75')! < MAX_AFFINITY_POINTS);
});

test('passageText usa el prefijo de e5, el título y el comienzo de la oferta', () => {
  const text = passageText(makeScored(1, { title: 'Data Engineer', text: 'x'.repeat(5000) }));
  assert.match(text, /^passage: Data Engineer\. x+$/);
  assert.equal(text.length, 'passage: Data Engineer. '.length + 600);
});

test('el embedder reutiliza vectores, calcula los nuevos y descarta las ofertas que ya no están', async (t) => {
  process.env.TRANSFORMERS_MODULE = new URL('./fake-transformers.ts', import.meta.url).href;
  process.env.SITE_BUCKET = 'bucket';
  const fake = await import(process.env.TRANSFORMERS_MODULE);
  const jobs = { updatedAt: 'x', source: {}, jobs: [makeScored(1), makeScored(2), makeScored(3)].map((j) => ({ ...j, categories: ['programming'] })) };
  const previous = { model: 'Xenova/multilingual-e5-small', dims: 384, updatedAt: 'x', vectors: { 'oferta-1': 'guardado', 'oferta-9': 'vieja' } };
  const written: Record<string, any> = {};
  t.mock.method(S3Client.prototype, 'send', async (command: any) => {
    const key = command.input.Key;
    if (command.constructor.name === 'PutObjectCommand') return void (written[key] = JSON.parse(command.input.Body));
    const body = key === 'data/jobs.json' ? jobs : previous;
    return { Body: { transformToString: async () => JSON.stringify(body) } };
  });

  const { handler } = await import('../src/functions/embedder/index.ts');
  const summary = await handler({}, { getRemainingTimeInMillis: () => 120_000 } as never);

  assert.deepEqual({ ...summary, durationMs: 0 }, { jobs: 3, reused: 1, embedded: 2, pending: 0, durationMs: 0 });
  const file = written['data/embeddings.json'];
  assert.deepEqual(Object.keys(file.vectors).sort(), ['oferta-1', 'oferta-2', 'oferta-3']);
  assert.equal(file.vectors['oferta-1'], 'guardado');
  assert.equal(decodeVector(file.vectors['oferta-2']).length, 384);
  assert.equal(fake.calls.flat().length, 2);
  assert.equal(fake.env.cacheDir, '/tmp/models');
});
