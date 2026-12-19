import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useJobs, useSettings } from '../lib/api.ts';
import { currentSession, handleCallback, type Session } from '../lib/auth.ts';
import styles from './App.module.css';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';
import { Hero } from './Hero.tsx';
import { JobsPanel } from './JobsPanel.tsx';
import { ProfilePanel } from './ProfilePanel.tsx';
import { Tabs, type TabId } from './Tabs.tsx';

export function App() {
  const { t } = useTranslation();
  const jobs = useJobs();
  const settings = useSettings();
  const [session, setSession] = useState<Session | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('jobs');

  useEffect(() => {
    handleCallback()
      .catch(() => 'auth.failed' as const)
      .then((error) => {
        const active = currentSession();
        setAuthError(error);
        setSession(active);
        if (active) setTab('profile');
      });
  }, []);

  return (
    <>
      <Header session={session} />
      <main>
        <Hero jobs={jobs.data} threshold={settings.data?.profile.threshold ?? 60} />
        <div className="container">
          {authError && (
            <p role="alert" className={styles.alert}>
              {t(authError)}
            </p>
          )}
          <Tabs active={tab} onChange={setTab} counts={{ jobs: jobs.data?.jobs.length }} />
          <section id="panel-jobs" role="tabpanel" aria-labelledby="tab-jobs" hidden={tab !== 'jobs'} className={styles.panel}>
            <JobsPanel query={jobs} />
          </section>
          <section id="panel-profile" role="tabpanel" aria-labelledby="tab-profile" hidden={tab !== 'profile'} className={styles.panel}>
            <ProfilePanel query={settings} session={session} />
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
