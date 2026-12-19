import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n/index.ts';
import type { PanelJob } from '../lib/api.ts';
import { toneOf } from '../lib/jobs.ts';
import { parseReason } from '../lib/reasons.ts';
import { ArrowIcon } from './icons.tsx';
import styles from './JobCard.module.css';

type Props = { job: PanelJob; index: number; active: boolean; onHover: (id: string | null) => void };

function formatSalary(job: PanelJob, lng: string) {
  if (!job.minSalary && !job.maxSalary) return null;
  const fmt = new Intl.NumberFormat(locale(lng), { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  return job.minSalary && job.maxSalary ? fmt.formatRange(job.minSalary, job.maxSalary) : fmt.format((job.minSalary || job.maxSalary)!);
}

export function JobCard({ job, index, active, onHover }: Props) {
  const { t, i18n } = useTranslation();
  const published = new Date(job.publishedAt);
  const date = new Intl.DateTimeFormat(locale(i18n.language), {
    day: 'numeric',
    month: 'short',
    year: published.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(published);
  const salary = formatSalary(job, i18n.language);
  // "Remote" en países repite lo que ya dice la modalidad.
  const places = job.countries.filter((c) => c !== 'Remote').join(', ');
  const meta = [t(`modality.${job.modality}`, { defaultValue: job.modality }), places, date, salary].filter(Boolean);

  return (
    <li
      id={`job-${job.id}`}
      className={styles.card}
      data-active={active || undefined}
      style={{ '--i': Math.min(index, 12) } as CSSProperties}
      onMouseEnter={() => onHover(job.id)}
      onMouseLeave={() => onHover(null)}
    >
      <div
        className={styles.dial}
        data-tone={toneOf(job.score)}
        style={{ '--s': job.score } as CSSProperties}
        role="img"
        aria-label={t('jobs.score', { score: job.score })}
      >
        <span className="mono">{job.score}</span>
      </div>

      <div className={styles.main}>
        <p className={`${styles.meta} mono`}>
          <span className={styles.company}>{job.company}</span>
          {meta.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </p>
        <h3 className={styles.title}>
          <a href={job.url} target="_blank" rel="noopener noreferrer" onFocus={() => onHover(job.id)} onBlur={() => onHover(null)}>
            {job.title}
          </a>
        </h3>
        {job.skills.length > 0 && (
          <ul className={styles.tags}>
            {job.skills.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        <details className={styles.why}>
          <summary>{t('jobs.why', { score: job.score })}</summary>
          <ul className={styles.breakdown}>
            {job.reasons.map(parseReason).map((r, i) => (
              <li key={i} data-sign={r.points === null ? undefined : r.points >= 0 ? 'pos' : 'neg'}>
                <span>{r.key ? t(r.key, r.vars) : r.raw}</span>
                <span className={styles.bar} style={{ '--w': Math.min(Math.abs(r.points ?? 0), 50) / 50 } as CSSProperties} />
                <span className={`${styles.points} mono`}>{r.points === null ? '' : `${r.points > 0 ? '+' : ''}${r.points}`}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <a className={styles.go} href={job.url} target="_blank" rel="noopener noreferrer" aria-label={t('jobs.open')} tabIndex={-1}>
        <ArrowIcon />
      </a>
    </li>
  );
}
