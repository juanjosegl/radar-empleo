import { Inject, Injectable } from '@nestjs/common';
import type { Snapshot } from '../../../lib/store.ts';
import type { JobsResponse } from '../../../contract.ts';
import { StoreService } from '../common/aws.module.ts';

// Términos de Get on Board: no mostrar datos con más de 24 h sin refrescar.
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_CACHE_MS = 60 * 1000;
const SOURCE = { name: 'Get on Board', url: 'https://www.getonbrd.com' };

export type JobsQuery = { minScore?: string; since?: string };

export function filterJobs(snapshot: Snapshot | undefined, params: JobsQuery, now: Date): JobsResponse | { error: string } {
  const minScore = params.minScore === undefined ? 0 : Number(params.minScore);
  const since = params.since === undefined ? 0 : Date.parse(params.since);
  if (!Number.isInteger(minScore) || minScore < 0 || minScore > 100) return { error: 'minScore debe ser un entero entre 0 y 100' };
  if (Number.isNaN(since)) return { error: 'since debe ser una fecha ISO 8601, por ejemplo 2026-12-01' };

  if (!snapshot) return { updatedAt: null, stale: true, source: SOURCE, jobs: [] };
  const stale = now.getTime() - Date.parse(snapshot.updatedAt) > STALE_AFTER_MS;
  const jobs = stale ? [] : snapshot.jobs.filter((job) => job.score >= minScore && Date.parse(job.publishedAt) >= since);
  return { updatedAt: snapshot.updatedAt, stale, source: SOURCE, jobs };
}

@Injectable()
export class JobsService {
  // El snapshot pesa cientos de KB: se guarda un minuto en memoria para no gastar capacidad de lectura en cada visita.
  private cached: { at: number; snapshot: Snapshot | undefined } | undefined;

  constructor(@Inject(StoreService) private readonly store: StoreService) {}

  async list(query: JobsQuery) {
    if (!this.cached || Date.now() - this.cached.at > SNAPSHOT_CACHE_MS) this.cached = { at: Date.now(), snapshot: await this.store.getSnapshot() };
    return filterJobs(this.cached.snapshot, query, new Date());
  }

  invalidate() {
    this.cached = undefined;
  }
}
