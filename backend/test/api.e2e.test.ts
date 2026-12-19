import 'reflect-metadata';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configureApp } from '../src/functions/api/app.module.ts';
import { CollectorService, StoreService } from '../src/functions/api/common/aws.module.ts';
import { DEFAULT_PROFILE, type Profile } from '../src/lib/score.ts';
import { buildSnapshot } from '../src/lib/store.ts';
import { makeScored } from './helpers.ts';

// DynamoDB y Lambda reemplazados por dobles en memoria: se prueba la app Nest completa (rutas, pipes, filtro de errores).
const store = {
  snapshot: buildSnapshot([makeScored(1, { score: 90 }), makeScored(2, { score: 40 })], new Date()),
  profile: DEFAULT_PROFILE as Profile,
  snapshotReads: 0,
  getSnapshot: async () => (store.snapshotReads++, store.snapshot),
  getProfile: async () => store.profile,
  saveProfile: async (p: Profile) => void (store.profile = p),
};
const collector = { triggers: 0, trigger: async () => void collector.triggers++ };

let app: INestApplication;
before(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StoreService)
    .useValue(store)
    .overrideProvider(CollectorService)
    .useValue(collector)
    .compile();
  app = await configureApp(moduleRef.createNestApplication({ bodyParser: false, logger: false })).init();
});
after(() => app.close());
beforeEach(() => {
  store.profile = DEFAULT_PROFILE;
  collector.triggers = 0;
});

test('GET /jobs devuelve las ofertas filtradas con caché pública de 5 minutos', async () => {
  const res = await request(app.getHttpServer()).get('/jobs?minScore=60').expect(200);
  assert.equal(res.headers['cache-control'], 'public, max-age=300');
  assert.deepEqual(res.body.jobs.map((j: { id: string }) => j.id), ['oferta-1']);
  assert.equal(res.body.source.name, 'Get on Board');
});

test('GET /jobs rechaza parámetros inválidos con { errors }', async () => {
  const res = await request(app.getHttpServer()).get('/jobs?minScore=abc').expect(400);
  assert.deepEqual(res.body, { errors: ['minScore debe ser un entero entre 0 y 100'] });
});

test('GET /settings devuelve el perfil y las categorías sin caché', async () => {
  const res = await request(app.getHttpServer()).get('/settings').expect(200);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.deepEqual(res.body.profile, DEFAULT_PROFILE);
  assert.equal(res.body.categories.programming, 'Programación');
});

test('PUT /settings valida, guarda, lanza el collector y limpia la caché de ofertas', async () => {
  const profile = { ...DEFAULT_PROFILE, threshold: 75, admin: true };
  const reads = store.snapshotReads;
  const res = await request(app.getHttpServer()).put('/settings').send(profile).expect(200);
  assert.deepEqual(res.body, { profile: { ...DEFAULT_PROFILE, threshold: 75 }, refreshing: true });
  assert.equal(store.profile.threshold, 75);
  assert.equal('admin' in store.profile, false);
  assert.equal(collector.triggers, 1);
  await request(app.getHttpServer()).get('/jobs').expect(200);
  assert.equal(store.snapshotReads, reads + 1);
});

test('PUT /settings responde 400 con los errores de validación y no guarda nada', async () => {
  const res = await request(app.getHttpServer()).put('/settings').send({ ...DEFAULT_PROFILE, threshold: 500 }).expect(400);
  assert.deepEqual(res.body, { errors: ['El umbral debe ser un entero entre 0 y 100'] });
  assert.equal(collector.triggers, 0);
});

test('PUT /settings con JSON inválido o demasiado grande responde con { errors }', async () => {
  const bad = await request(app.getHttpServer()).put('/settings').set('content-type', 'application/json').send('{"skills":').expect(400);
  assert.deepEqual(bad.body, { errors: ['El cuerpo no es JSON válido'] });
  const big = await request(app.getHttpServer())
    .put('/settings')
    .send({ ...DEFAULT_PROFILE, padding: 'x'.repeat(60_000) })
    .expect(413);
  assert.deepEqual(big.body, { errors: ['El perfil es demasiado grande'] });
});

test('rutas desconocidas responden 404 con { errors }', async () => {
  const res = await request(app.getHttpServer()).get('/nada').expect(404);
  assert.deepEqual(res.body, { errors: ['Ruta no encontrada'] });
});
