import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n/index.ts';
import { login, logout, type Session } from '../lib/auth.ts';
import { useTheme, type ThemeChoice } from '../lib/preferences.ts';
import styles from './Header.module.css';
import { MoonIcon, SunIcon, SystemIcon } from './icons.tsx';

const THEMES: { id: ThemeChoice; icon: () => React.JSX.Element }[] = [
  { id: 'system', icon: SystemIcon },
  { id: 'light', icon: SunIcon },
  { id: 'dark', icon: MoonIcon },
];

export function Header({ session }: { session: Session | null }) {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useTheme();

  return (
    <header className={styles.header}>
      <div className={`container ${styles.bar}`}>
        <a href="/" className={styles.brand} aria-label={t('brand.home')}>
          <span className={styles.mark} aria-hidden="true" />
          <span className={styles.wordmark}>{t('brand.name')}</span>
        </a>

        <div className={styles.controls}>
          <div role="group" aria-label={t('controls.language')} className={styles.segmented}>
            {LANGUAGES.map((lng) => (
              <button key={lng} type="button" lang={lng} aria-pressed={i18n.language === lng} onClick={() => i18n.changeLanguage(lng)} className="mono">
                {lng.toUpperCase()}
              </button>
            ))}
          </div>

          <div role="group" aria-label={t('controls.theme')} className={styles.segmented}>
            {THEMES.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={theme === id}
                aria-label={t(`controls.${id}`)}
                title={t(`controls.${id}`)}
                onClick={() => setTheme(id)}
              >
                <Icon />
              </button>
            ))}
          </div>

          {session ? (
            <div className={styles.session}>
              <span className={`${styles.email} mono`} title={t('session.signedAs', { email: session.email })}>
                {session.email}
              </span>
              <button type="button" className="btn btn-ghost btn-small" onClick={logout}>
                {t('session.logout')}
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-small" onClick={login}>
              {t('session.login')}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
