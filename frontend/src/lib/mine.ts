import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import type { JobsResponse, PublicJobsFile } from '../../../backend/src/contract.ts';
import { affinityPoints, decodeVector, EMBEDDING_MODEL, type EmbeddingsFile } from '../../../backend/src/lib/embeddings.ts';
import { scoreJob } from '../../../backend/src/lib/score.ts';
import type { Profile } from './api.ts';

// Perfil de un visitante: vive solo en este navegador. El del dueño sigue en DynamoDB.
// Del CV solo se guarda su vector (384 números): ni el archivo ni el texto.
const PROFILE_KEY = 'radar.profile';
const CV_KEY = 'radar.cvVector';
const STALE_MS = 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
  };
}

// Volver al perfil del autor borra también el vector del CV.
export function setMyProfile(profile: Profile | null, cvVector?: string | null) {
  write(PROFILE_KEY, profile && JSON.stringify(profile));
  if (!profile) write(CV_KEY, null);
  else if (cvVector !== undefined) write(CV_KEY, cvVector && JSON.stringify({ model: EMBEDDING_MODEL, vector: cvVector }));
  listeners.forEach((notify) => notify());
}

export function useMyProfile(): Profile | null {
  return parseProfile(useSyncExternalStore(subscribe, () => read(PROFILE_KEY)));
}

export function useMyCvVector(): Int8Array | null {
  return parseVector(useSyncExternalStore(subscribe, () => read(CV_KEY)));
}

// Se memoriza por texto para que React reciba el mismo objeto mientras no cambie lo guardado.
function memo<T>(parse: (raw: string) => T | null) {
  let last: { raw: string | null; value: T | null } = { raw: null, value: null };
  return (raw: string | null): T | null => {
    if (raw === last.raw) return last.value;
    let value: T | null = null;
    try {
      value = raw ? parse(raw) : null;
    } catch {
      // Un valor dañado se ignora: el visitante vuelve al perfil del autor.
    }
    last = { raw, value };
    return value;
  };
}

const parseProfile = memo<Profile>((raw) => {
  const value = JSON.parse(raw) as Profile;
  return value && Array.isArray(value.skills) && Array.isArray(value.categories) ? value : null;
});

const parseVector = memo<Int8Array>((raw) => {
  const { model, vector } = JSON.parse(raw) as { model: string; vector: string };
  // Un vector de otro modelo no es comparable con los de las ofertas.
  return model === EMBEDDING_MODEL ? decodeVector(vector) : null;
});

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

// Todas las ofertas activas con su texto, publicadas por el collector junto al panel.
export const usePublicJobs = (enabled: boolean) =>
  useQuery({ queryKey: ['public-jobs'], enabled, staleTime: 5 * 60_000, queryFn: () => getJson<PublicJobsFile>('/data/jobs.json') });

// Vectores de las ofertas, publicados por el embedder. Solo se piden si el visitante calculó la afinidad.
export const usePublicEmbeddings = (enabled: boolean) =>
  useQuery({ queryKey: ['public-embeddings'], enabled, staleTime: 5 * 60_000, queryFn: () => getJson<EmbeddingsFile>('/data/embeddings.json') });

// El mismo motor de puntaje que la Lambda, aplicado en el navegador con el perfil del visitante.
// La afinidad con el CV, si existe, se suma como un motivo más para que el puntaje siga siendo explicable.
export type CvAffinity = { cv: Int8Array; vectors: Record<string, string> };

export function scorePublicJobs(file: PublicJobsFile, profile: Profile, ai?: CvAffinity): JobsResponse {
  const inScope = file.jobs.filter((job) => job.categories.some((c) => profile.categories.includes(c)));
  // La afinidad se mide contra las ofertas de las categorías elegidas, no contra todo Get on Board.
  const affinity = ai && affinityPoints(ai.cv, Object.fromEntries(inScope.filter((job) => ai.vectors[job.id]).map((job) => [job.id, ai.vectors[job.id]])));
  const jobs = inScope
    .map((job) => {
      const { text, categories, ...panel } = job;
      void categories; // el panel no la usa: se quita junto con el texto para no guardarla en memoria
      const scored = scoreJob({ ...panel, text }, profile);
      const points = affinity?.get(job.id) ?? 0;
      if (points > 0) {
        scored.score = Math.min(100, scored.score + points);
        scored.reasons = [...scored.reasons, `Afinidad con tu CV (+${points})`];
      }
      return { ...panel, ...scored };
    })
    .filter((job) => job.score > 0)
    .sort((a, b) => b.score - a.score);
  // Igual que la API: con más de 24 horas sin actualizar, los datos no se muestran.
  const stale = Date.now() - new Date(file.updatedAt).getTime() > STALE_MS;
  return { updatedAt: file.updatedAt, stale, source: file.source, jobs };
}
