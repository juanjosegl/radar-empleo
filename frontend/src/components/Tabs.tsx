import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Tabs.module.css';

export type TabId = 'jobs' | 'profile';
const TABS: TabId[] = ['jobs', 'profile'];

type Props = { active: TabId; onChange: (tab: TabId) => void; counts: Partial<Record<TabId, number>> };

// Pestañas accesibles: flechas, Inicio y Fin mueven el foco y la selección (patrón ARIA de tabs).
export function Tabs({ active, onChange, counts }: Props) {
  const { t } = useTranslation();

  function onKeyDown(event: KeyboardEvent) {
    const index = TABS.indexOf(active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = TABS[(next + TABS.length) % TABS.length];
    onChange(tab);
    document.getElementById(`tab-${tab}`)?.focus();
  }

  return (
    <div role="tablist" aria-label={t('tabs.label')} className={styles.tabs} onKeyDown={onKeyDown}>
      {TABS.map((tab) => (
        <button
          key={tab}
          id={`tab-${tab}`}
          role="tab"
          type="button"
          aria-selected={active === tab}
          aria-controls={`panel-${tab}`}
          tabIndex={active === tab ? 0 : -1}
          className={styles.tab}
          onClick={() => onChange(tab)}
        >
          {t(`tabs.${tab}`)}
          {counts[tab] !== undefined && <span className={`${styles.count} mono`}>{counts[tab]}</span>}
        </button>
      ))}
    </div>
  );
}
