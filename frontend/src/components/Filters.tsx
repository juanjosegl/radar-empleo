import { useTranslation } from 'react-i18next';
import { DEFAULT_FILTERS, MODALITIES, type Filters as FilterState } from '../lib/jobs.ts';
import styles from './Filters.module.css';
import { SearchIcon } from './icons.tsx';

type Props = { value: FilterState; onChange: (value: FilterState) => void; skills: string[] };

const DAYS = [0, 3, 7, 14, 30];
const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function Filters({ value, onChange, skills }: Props) {
  const { t } = useTranslation();
  const set = <K extends keyof FilterState>(key: K, v: FilterState[K]) => onChange({ ...value, [key]: v });

  return (
    <form className={styles.filters} aria-label={t('filters.title')} onSubmit={(e) => e.preventDefault()}>
      <div className={styles.head}>
        <h2 className="eyebrow">{t('filters.title')}</h2>
        <button type="button" className={styles.reset} onClick={() => onChange(DEFAULT_FILTERS)}>
          {t('filters.reset')}
        </button>
      </div>

      <label className={`field ${styles.search}`}>
        <span className="sr-only">{t('filters.search')}</span>
        <SearchIcon />
        <input className="input" type="search" value={value.q} placeholder={t('filters.searchPlaceholder')} onChange={(e) => set('q', e.target.value)} />
      </label>

      <label className="field">
        <span className={styles.rangeLabel}>
          {t('filters.minScore')}
          <output className="mono">{value.minScore}</output>
        </span>
        <input type="range" min={0} max={100} step={5} value={value.minScore} onChange={(e) => set('minScore', Number(e.target.value))} />
      </label>

      <div className={styles.row}>
        <label className="field">
          <span>{t('filters.posted')}</span>
          <select className="input" value={value.days} onChange={(e) => set('days', Number(e.target.value))}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {t(`filters.days.${d}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('filters.sort')}</span>
          <select className="input" value={value.sort} onChange={(e) => set('sort', e.target.value as FilterState['sort'])}>
            <option value="score">{t('filters.sortScore')}</option>
            <option value="date">{t('filters.sortDate')}</option>
          </select>
        </label>
      </div>

      <fieldset className={styles.group}>
        <legend className="label">{t('filters.modality')}</legend>
        <div className={styles.chips}>
          {MODALITIES.map((m) => (
            <label key={m} className="chip">
              <input type="checkbox" checked={value.modalities.includes(m)} onChange={() => set('modalities', toggle(value.modalities, m))} />
              {t(`modality.${m}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {skills.length > 0 && (
        <fieldset className={styles.group}>
          <legend className="label">{t('filters.skills')}</legend>
          <p className={styles.hint}>{t('filters.skillsHint')}</p>
          <div className={styles.chips}>
            {skills.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={value.skills.includes(s)} onClick={() => set('skills', toggle(value.skills, s))}>
                {s}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </form>
  );
}
