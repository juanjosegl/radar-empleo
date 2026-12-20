import type { UseQueryResult } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { JobsResponse } from '../../../backend/src/contract.ts';
import { allSkills, applyFilters, DEFAULT_FILTERS } from '../lib/jobs.ts';
import { Filters } from './Filters.tsx';
import { JobCard } from './JobCard.tsx';
import styles from './JobsPanel.module.css';
import { Radar } from './Radar.tsx';

// Las ofertas pueden venir de la API (perfil del autor) o puntuadas en el navegador (perfil del visitante).
export type JobsQuery = Pick<UseQueryResult<JobsResponse>, 'data' | 'isPending' | 'isError' | 'isSuccess'> & { refetch: () => unknown };

export function JobsPanel({ query }: { query: JobsQuery }) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [hovered, setHovered] = useState<string | null>(null);
  // La búsqueda escribe sin esperar al filtrado: React lo recalcula con prioridad baja.
  const deferred = useDeferredValue(filters);
  const all = useMemo(() => query.data?.jobs ?? [], [query.data]);
  const skills = useMemo(() => allSkills(all), [all]);
  const shown = useMemo(() => applyFilters(all, deferred), [all, deferred]);

  return (
    <div className={styles.layout}>
      <aside className={styles.aside}>
        <Radar jobs={shown} hovered={hovered} onHover={setHovered} />
        <Filters value={filters} onChange={setFilters} skills={skills} />
      </aside>

      <div className={styles.results}>
        <p className={`${styles.count} mono`} role="status" aria-live="polite">
          {query.isSuccess && t('jobs.count', { shown: shown.length, total: all.length })}
        </p>

        {query.isPending && (
          <ul className={styles.list} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className={styles.skeleton} style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </ul>
        )}

        {query.isError && (
          <div className={styles.notice} role="alert">
            <p>{t('jobs.error')}</p>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => query.refetch()}>
              {t('jobs.retry')}
            </button>
          </div>
        )}

        {query.data?.stale && <p className={styles.notice}>{t('jobs.stale')}</p>}

        {query.isSuccess && query.data && !query.data.stale && (
          <ul className={styles.list}>
            {shown.map((job, i) => (
              <JobCard key={job.id} job={job} index={i} active={hovered === job.id} onHover={setHovered} />
            ))}
            {!shown.length && (
              <li className={styles.empty}>
                <p className={styles.emptyTitle}>{t('jobs.empty')}</p>
                <p>{t('jobs.emptyHint')}</p>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
