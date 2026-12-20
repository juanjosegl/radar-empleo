import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeById, mergeByCategory, normalize, stripHtml, type RawJob } from '../src/lib/normalize.ts';

// Oferta sintética con la misma forma que devuelve la API de Get on Board.
const raw: RawJob = {
  id: 'desarrollador-full-stack-acme-remote',
  links: { public_url: 'https://www.getonbrd.com/jobs/desarrollador-full-stack-acme-remote' },
  attributes: {
    title: '  Desarrollador Full Stack  ',
    description: '<ul><li>NestJS &amp; React</li><li>Inglés&nbsp;intermedio</li></ul>',
    functions: '<p>Construir APIs</p>',
    desirable: '',
    projects: undefined,
    remote_modality: 'fully_remote',
    countries: ['Remote'],
    lang: 'es',
    published_at: 1797609984,
    min_salary: 2000,
    max_salary: null,
    company: { data: { id: 'acme', attributes: { name: 'Acme' } } },
  },
};

test('stripHtml quita etiquetas, decodifica entidades y compacta espacios', () => {
  assert.equal(stripHtml('<p>A &amp; B</p>\n<p>C&nbsp;D</p>'), 'A & B C D');
  assert.equal(stripHtml('&amp;lt;'), '&lt;');
  assert.equal(stripHtml(undefined), '');
});

test('normalize convierte la oferta cruda al formato interno', () => {
  const job = normalize(raw);
  assert.equal(job.id, raw.id);
  assert.equal(job.source, 'getonbrd');
  assert.equal(job.title, 'Desarrollador Full Stack');
  assert.equal(job.company, 'Acme');
  assert.equal(job.url, raw.links.public_url);
  assert.equal(job.modality, 'fully_remote');
  assert.equal(job.publishedAt, '2026-12-18T16:06:24.000Z');
  assert.equal(job.minSalary, 2000);
  assert.equal(job.maxSalary, null);
  assert.match(job.text, /NestJS & React Inglés intermedio Construir APIs/);
});

test('normalize usa el id de la empresa si no viene expandida', () => {
  const job = normalize({ ...raw, attributes: { ...raw.attributes, company: { data: { id: 'acme' } } } });
  assert.equal(job.company, 'acme');
  const sinEmpresa = normalize({ ...raw, attributes: { ...raw.attributes, company: undefined } });
  assert.equal(sinEmpresa.company, 'Sin empresa');
});

test('dedupeById elimina ofertas repetidas entre categorías', () => {
  const job = normalize(raw);
  const other = { ...job, id: 'otra' };
  assert.deepEqual(dedupeById([job, other, { ...job }]).map((j) => j.id), [job.id, 'otra']);
});

test('mergeByCategory guarda cada oferta una vez con todas sus categorías', () => {
  const job = (id: string) => ({ ...normalize(raw), id });
  const merged = mergeByCategory([
    { category: 'programming', job: job('a') },
    { category: 'sysadmin-devops-qa', job: job('a') },
    { category: 'programming', job: job('a') },
    { category: 'design-ux', job: job('b') },
  ]);
  assert.deepEqual(
    merged.map((j) => [j.id, j.categories]),
    [
      ['a', ['programming', 'sysadmin-devops-qa']],
      ['b', ['design-ux']],
    ],
  );
});
