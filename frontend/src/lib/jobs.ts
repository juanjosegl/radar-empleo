import type { PanelJob } from './api.ts';

export const MODALITIES = ['fully_remote', 'remote_local', 'hybrid', 'no_remote'] as const;

export type Filters = {
  q: string;
  minScore: number;
  days: number; // 0 = cualquier fecha
  sort: 'score' | 'date';
  modalities: string[];
  skills: string[]; // la oferta debe tener todas
};

export const DEFAULT_FILTERS: Filters = { q: '', minScore: 60, days: 0, sort: 'score', modalities: [...MODALITIES], skills: [] };

export function applyFilters(jobs: PanelJob[], f: Filters, now = Date.now()): PanelJob[] {
  const q = f.q.trim().toLowerCase();
  const since = f.days ? now - f.days * 86_400_000 : 0;
  return jobs
    .filter((j) => j.score >= f.minScore)
    .filter((j) => Date.parse(j.publishedAt) >= since)
    .filter((j) => f.modalities.includes(j.modality))
    .filter((j) => f.skills.every((s) => j.skills.includes(s)))
    .filter((j) => !q || [j.title, j.company, ...j.reasons].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (f.sort === 'date' ? Date.parse(b.publishedAt) - Date.parse(a.publishedAt) : b.score - a.score));
}

export function allSkills(jobs: PanelJob[]): string[] {
  return [...new Set(jobs.flatMap((j) => j.skills))].sort((a, b) => a.localeCompare(b));
}

export type Stats = { total: number; aboveThreshold: number; average: number; remoteShare: number };

export function computeStats(jobs: PanelJob[], threshold: number): Stats {
  const total = jobs.length;
  if (!total) return { total, aboveThreshold: 0, average: 0, remoteShare: 0 };
  return {
    total,
    aboveThreshold: jobs.filter((j) => j.score >= threshold).length,
    average: Math.round(jobs.reduce((sum, j) => sum + j.score, 0) / total),
    remoteShare: Math.round((jobs.filter((j) => j.modality === 'fully_remote' || j.modality === 'remote_local').length / total) * 100),
  };
}

export type Tone = 'high' | 'mid' | 'low';
export const toneOf = (score: number): Tone => (score >= 80 ? 'high' : score >= 60 ? 'mid' : 'low');

// Posición de cada oferta en el radar: más cerca del centro = mejor puntaje. El ángulo sale del id, así no salta entre visitas.
export type Blip = { job: PanelJob; x: number; y: number };

export function radarBlips(jobs: PanelJob[], max = 32): Blip[] {
  return [...jobs]
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((job) => {
      let hash = 0;
      for (const ch of job.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      const angle = ((hash % 360) * Math.PI) / 180;
      const radius = Math.min(0.92, Math.max(0.1, (100 - job.score) / 75));
      return { job, x: 50 + Math.cos(angle) * radius * 50, y: 50 + Math.sin(angle) * radius * 50 };
    });
}
