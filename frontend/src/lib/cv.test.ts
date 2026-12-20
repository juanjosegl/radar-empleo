import { describe, expect, it } from 'vitest';
import type { PublicJobsFile } from '../../../backend/src/contract.ts';
import { DEFAULT_PROFILE } from '../../../backend/src/lib/score.ts';
import { decodeVector, encodeVector } from '../../../backend/src/lib/embeddings.ts';
import { docxText, profileFromCv, readCv } from './cv.ts';
import { scorePublicJobs } from './mine.ts';

const CV = `Desarrolladora Full Stack en Bogotá, Colombia.
Experiencia con React, React.js y Next.js en el frontend; Python y Django en el backend; Python para scripts y Python en datos.
Despliegues en AWS con Docker. Pruebas con Cypress. Inglés C1.`;

describe('profileFromCv', () => {
  it('detecta tecnologías, pesa por repetición y deduce categorías, país e inglés', () => {
    const { profile, found } = profileFromCv(CV, DEFAULT_PROFILE);
    expect(found).toEqual(expect.arrayContaining(['React', 'Next.js', 'Python', 'Django', 'AWS', 'Docker', 'Cypress']));
    expect(found).not.toContain('Laravel');
    expect(profile.skills.find((s) => s.name === 'Python')?.points).toBe(10);
    expect(profile.skills.find((s) => s.name === 'Docker')?.points).toBe(5);
    expect(profile.categories).toEqual(['programming', 'sysadmin-devops-qa']);
    expect(profile.onsiteCountries).toEqual(['Colombia']);
    expect(profile.penalizeAdvancedEnglish).toBe(false);
    expect(profile.threshold).toBe(DEFAULT_PROFILE.threshold);
  });

  it('conserva el perfil base si el CV no menciona tecnologías conocidas', () => {
    const { profile, found } = profileFromCv('Contadora con diez años de experiencia.', DEFAULT_PROFILE);
    expect(found).toEqual([]);
    expect(profile.skills).toBe(DEFAULT_PROFILE.skills);
    expect(profile.penalizeAdvancedEnglish).toBe(true);
  });

  it('extrae el texto de un DOCX y rechaza formatos desconocidos', async () => {
    expect(docxText('<w:p><w:r><w:t>Node &amp; React</w:t></w:r></w:p><w:p><w:t>AWS</w:t></w:p>')).toBe('Node & React\nAWS\n');
    expect(await readCv(new File(['Vue y Laravel'], 'cv.txt'))).toBe('Vue y Laravel');
    await expect(readCv(new File(['x'], 'cv.png'))).rejects.toThrow('cv.unsupported');
  });
});

describe('scorePublicJobs', () => {
  const base = { source: 'getonbrd' as const, company: 'Acme', url: 'https://x', modality: 'fully_remote', countries: ['Remote'], lang: 'es', publishedAt: '2026-12-18T00:00:00.000Z', minSalary: null, maxSalary: null };
  const file: PublicJobsFile = {
    updatedAt: new Date().toISOString(),
    source: { name: 'Get on Board', url: 'https://www.getonbrd.com' },
    jobs: [
      { ...base, id: 'a', title: 'Backend', text: 'Python y Django', categories: ['programming'] },
      { ...base, id: 'b', title: 'Frontend', text: 'React', categories: ['programming'] },
      { ...base, id: 'c', title: 'Diseño', text: 'Figma', categories: ['design-ux'] },
    ],
  };

  it('puntúa con el perfil del visitante, solo en sus categorías y sin el texto completo', () => {
    const { profile } = profileFromCv(CV, DEFAULT_PROFILE);
    const result = scorePublicJobs(file, profile);
    expect(result.stale).toBe(false);
    expect(result.jobs.map((j) => j.id)).toEqual(['a', 'b']);
    expect(result.jobs[0].skills).toEqual(['Python', 'Django']);
    expect(result.jobs[0]).not.toHaveProperty('text');
    expect(result.jobs[0]).not.toHaveProperty('categories');
  });

  it('marca como viejos los datos de más de 24 horas', () => {
    expect(scorePublicJobs({ ...file, updatedAt: '2020-01-01T00:00:00.000Z' }, DEFAULT_PROFILE).stale).toBe(true);
  });

  it('suma la afinidad con el CV como un motivo más, solo dentro de las categorías elegidas', () => {
    const axis = (i: number) => Array.from({ length: 384 }, (_, d) => (d === i ? 1 : 0));
    const many: PublicJobsFile = {
      ...file,
      jobs: Array.from({ length: 20 }, (_, i) => ({ ...file.jobs[0], id: `j${i}`, categories: [i === 19 ? 'design-ux' : 'programming'] })),
    };
    const vectors = Object.fromEntries(many.jobs.map((j, i) => [j.id, encodeVector(axis(i === 3 ? 0 : 1 + i))]));
    const plain = scorePublicJobs(many, DEFAULT_PROFILE);
    const result = scorePublicJobs(many, DEFAULT_PROFILE, { cv: decodeVector(encodeVector(axis(0))), vectors });
    const top = result.jobs[0];
    expect(top.id).toBe('j3');
    expect(top.reasons.at(-1)).toBe('Afinidad con tu CV (+20)');
    expect(top.score).toBe(Math.min(100, plain.jobs.find((j) => j.id === 'j3')!.score + 20));
    expect(result.jobs.map((j) => j.id)).not.toContain('j19');
  });
});
