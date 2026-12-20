import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useJobs, useSettings } from '../lib/api.ts';
import { currentSession, handleCallback, type Session } from '../lib/auth.ts';
import { scorePublicJobs, setMyProfile, useMyCvVector, useMyProfile, usePublicEmbeddings, usePublicJobs } from '../lib/mine.ts';
import styles from './App.module.css';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';
import { Hero } from './Hero.tsx';
import { JobsPanel, type JobsQuery } from './JobsPanel.tsx';
import { ProfilePanel } from './ProfilePanel.tsx';
import { Tabs, type TabId } from './Tabs.tsx';

export function App() {
  const { t } = useTranslation();
  const authorJobs = useJobs();
  const settings = useSettings();
  const [session, setSession] = useState<Session | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('jobs');

  // Con sesión manda el perfil del radar (DynamoDB). Sin sesión, el visitante puede usar el suyo.
  const mine = useMyProfile();
  const own = !session && mine ? mine : null;
  const cvVector = useMyCvVector();
  const publicJobs = usePublicJobs(Boolean(own));
  const embeddings = usePublicEmbeddings(Boolean(own && cvVector));
  const aiActive = Boolean(own && cvVector && embeddings.data);
  const scored = useMemo(() => {
    if (!own || !publicJobs.data) return undefined;
    return scorePublicJobs(publicJobs.data, own, cvVector && embeddings.data ? { cv: cvVector, vectors: embeddings.data.vectors } : undefined);
  }, [own, publicJobs.data, cvVector, embeddings.data]);
  const jobs: JobsQuery = own
    ? { data: scored, isPending: publicJobs.isPending, isError: publicJobs.isError, isSuccess: Boolean(scored), refetch: publicJobs.refetch }
    : authorJobs;
  const threshold = own?.threshold ?? settings.data?.profile.threshold ?? 60;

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
        <Hero jobs={jobs.data} threshold={threshold} />
        <div className="container">
          {authError && (
            <p role="alert" className={styles.alert}>
              {t(authError)}
            </p>
          )}
          <Tabs active={tab} onChange={setTab} counts={{ jobs: jobs.data?.jobs.length }} />
          <section id="panel-jobs" role="tabpanel" aria-labelledby="tab-jobs" hidden={tab !== 'jobs'} className={styles.panel}>
            {!session && (
              <p className={styles.lens}>
                <span className={styles.lensDot} data-own={own ? true : undefined} aria-hidden="true" />
                <span>{t(own ? (aiActive ? 'lens.mineAi' : 'lens.mine') : 'lens.author')}</span>
                {own ? (
                  <button type="button" className="link-button" onClick={() => setMyProfile(null)}>
                    {t('lens.backToAuthor')}
                  </button>
                ) : (
                  <button type="button" className="link-button" onClick={() => setTab('profile')}>
                    {t('lens.useMine')}
                  </button>
                )}
              </p>
            )}
            <JobsPanel query={jobs} />
          </section>
          <section id="panel-profile" role="tabpanel" aria-labelledby="tab-profile" hidden={tab !== 'profile'} className={styles.panel}>
            <ProfilePanel query={settings} session={session} mine={mine} hasCvVector={Boolean(cvVector)} onApplied={() => setTab('jobs')} />
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
