import { useQuery } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import type { JobsResponse, PublicJobsFile } from '../../../backend/src/contract.ts';
import { scoreJob } from '../../../backend/src/lib/score.ts';
import type { Profile } from './api.ts';

// Perfil de un visitante: vive solo en este navegador. El del dueño sigue en DynamoDB.
const KEY = 'radar.profile';
const STALE_MS = 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setMyProfile(profile: Profile | null) {
  if (profile) localStorage.setItem(KEY, JSON.stringify(profile));
  else localStorage.removeItem(KEY);
  listeners.forEach((notify) => notify());
}

export function useMyProfile(): Profile | null {
  const subscribe = useCallback((notify: () => void) => {
    listeners.add(notify);
    window.addEventListener('storage', notify);
    return () => {
      listeners.delete(notify);
      window.removeEventListener('storage', notify);
    };
  }, []);
  const raw = useSyncExternalStore(subscribe, read);
  return parse(raw);
}

// Se memoriza por texto para que React reciba el mismo objeto mientras no cambie lo guardado.
let last: { raw: string | null; profile: Profile | null } = { raw: null, profile: null };
function parse(raw: string | null): Profile | null {
  if (raw === last.raw) return last.profile;
  let profile: Profile | null = null;
  try {
    const value = raw ? (JSON.parse(raw) as Profile) : null;
    if (value && Array.isArray(value.skills) && Array.isArray(value.categories)) profile = value;
  } catch {
    // Un valor dañado se ignora: el visitante vuelve al perfil del autor.
  }
  last = { raw, profile };
  return profile;
}

// Todas las ofertas activas con su texto, publicadas por el collector junto al panel.
export const usePublicJobs = (enabled: boolean) =>
  useQuery({
    queryKey: ['public-jobs'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await fetch('/data/jobs.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as PublicJobsFile;
    },
  });

// El mismo motor de puntaje que la Lambda, aplicado en el navegador con el perfil del visitante.
export function scorePublicJobs(file: PublicJobsFile, profile: Profile): JobsResponse {
  const jobs = file.jobs
    .filter((job) => job.categories.some((c) => profile.categories.includes(c)))
    .map((job) => {
      const { text, categories, ...panel } = job;
      void categories; // el panel no la usa: se quita junto con el texto para no guardarla en memoria
      return { ...panel, ...scoreJob({ ...panel, text }, profile) };
    })
    .filter((job) => job.score > 0)
    .sort((a, b) => b.score - a.score);
  // Igual que la API: con más de 24 horas sin actualizar, los datos no se muestran.
  const stale = Date.now() - new Date(file.updatedAt).getTime() > STALE_MS;
  return { updatedAt: file.updatedAt, stale, source: file.source, jobs };
}
