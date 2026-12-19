import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { PanelJob } from '../lib/api.ts';
import { radarBlips, toneOf } from '../lib/jobs.ts';
import styles from './Radar.module.css';

// Anillos en los puntajes 80, 60 y 40, con la misma escala que radarBlips.
const RINGS = [80, 60, 40].map((score) => ({ score, size: ((100 - score) / 75) * 100 }));

type Props = { jobs: PanelJob[]; hovered: string | null; onHover: (id: string | null) => void };

function focusJob(id: string) {
  const card = document.getElementById(`job-${id}`);
  card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card?.querySelector('a')?.focus({ preventScroll: true });
}

// Vista decorativa para el ratón: la lista de ofertas ya ofrece todo esto con teclado y lector de pantalla.
export function Radar({ jobs, hovered, onHover }: Props) {
  const { t } = useTranslation();
  const blips = useMemo(() => radarBlips(jobs), [jobs]);

  return (
    <figure className={styles.radar}>
      <div className={styles.scope} aria-hidden="true">
        {RINGS.map(({ score, size }) => (
          <span key={score} className={styles.ring} style={{ width: `${size}%` }}>
            <span className={`${styles.ringLabel} mono`}>{score}</span>
          </span>
        ))}
        <span className={styles.sweep} />
        {blips.map(({ job, x, y }) => (
          <button
            key={job.id}
            type="button"
            tabIndex={-1}
            className={styles.blip}
            data-tone={toneOf(job.score)}
            data-active={hovered === job.id || undefined}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={t('radar.blip', { title: job.title, company: job.company, score: job.score })}
            onMouseEnter={() => onHover(job.id)}
            onMouseLeave={() => onHover(null)}
            onClick={() => focusJob(job.id)}
          />
        ))}
      </div>
      <figcaption className={`${styles.caption} mono`}>{t('radar.legend')}</figcaption>
    </figure>
  );
}
