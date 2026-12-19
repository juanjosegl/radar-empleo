import { useTranslation } from 'react-i18next';
import type { JobsResponse } from '../../../backend/src/contract.ts';
import { relativeTime } from '../i18n/index.ts';
import { computeStats } from '../lib/jobs.ts';
import styles from './Hero.module.css';

type Props = { jobs: JobsResponse | undefined; threshold: number };

export function Hero({ jobs, threshold }: Props) {
  const { t, i18n } = useTranslation();
  const stats = jobs ? computeStats(jobs.jobs, threshold) : null;
  const value = (n: number | undefined, suffix = '') => (n === undefined ? '—' : `${n}${suffix}`);

  return (
    <section className={styles.hero}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.copy}>
          <p className="eyebrow">{t('hero.eyebrow')}</p>
          <h1 className={styles.title}>
            {t('hero.lead')} <em>{t('hero.accent')}</em>
          </h1>
          <p className={styles.body}>{t('hero.body')}</p>
          <p className={`${styles.live} mono`}>
            <span className={styles.pulse} aria-hidden="true" />
            {t('hero.live')} ·{' '}
            {jobs?.updatedAt ? (
              <time dateTime={jobs.updatedAt} title={new Date(jobs.updatedAt).toLocaleString(i18n.language)}>
                {t('hero.updated', { time: relativeTime(jobs.updatedAt, i18n.language) })}
              </time>
            ) : (
              t('hero.waiting')
            )}
          </p>
        </div>

        <dl className={styles.stats} aria-label={t('stats.label')}>
          <div>
            <dt>{t('stats.total')}</dt>
            <dd className="mono">{value(stats?.total)}</dd>
          </div>
          <div className={styles.accent}>
            <dt>{t('stats.above', { threshold })}</dt>
            <dd className="mono">{value(stats?.aboveThreshold)}</dd>
          </div>
          <div>
            <dt>{t('stats.average')}</dt>
            <dd className="mono">{value(stats?.average)}</dd>
          </div>
          <div>
            <dt>{t('stats.remote')}</dt>
            <dd className="mono">{value(stats?.remoteShare, '%')}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
