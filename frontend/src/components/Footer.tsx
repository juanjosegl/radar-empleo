import { Trans, useTranslation } from 'react-i18next';
import { CONFIG } from '../config.ts';
import styles from './Footer.module.css';
import { ArrowIcon } from './icons.tsx';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <p>
          <Trans i18nKey="footer.source" components={{ link: <a href="https://www.getonbrd.com" rel="noopener" target="_blank" className={styles.link} /> }} />
        </p>
        <p className={`${styles.stack} mono`}>{t('footer.stack')}</p>
        <a href={CONFIG.repoUrl} rel="noopener" target="_blank" className={styles.link}>
          {t('footer.code')} <ArrowIcon />
        </a>
      </div>
    </footer>
  );
}
