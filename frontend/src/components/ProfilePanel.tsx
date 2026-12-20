import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { type ChangeEvent, type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { SettingsResponse } from '../../../backend/src/contract.ts';
import { validateProfile } from '../../../backend/src/lib/validate.ts';
import { ApiError, useSaveProfile, type Profile } from '../lib/api.ts';
import { login, type Session } from '../lib/auth.ts';
import { EMBEDDING_DOWNLOAD_MB, embedCv, profileFromCv, readCv } from '../lib/cv.ts';
import { setMyProfile } from '../lib/mine.ts';
import { fromForm, toForm, type ProfileForm as FormValues } from '../lib/profile.ts';
import { CloseIcon, PlusIcon, UploadIcon } from './icons.tsx';
import styles from './ProfilePanel.module.css';

// El collector tarda menos de un minuto y la API guarda el snapshot en caché otro minuto.
const RESCORE_SECONDS = 65;

type Props = { query: UseQueryResult<SettingsResponse>; session: Session | null; mine?: Profile | null; hasCvVector?: boolean; onApplied?: () => void };

export function ProfilePanel({ query, session, mine = null, hasCvVector = false, onApplied }: Props) {
  const { t } = useTranslation();
  if (query.isPending) return <div className={styles.loading} aria-hidden="true" />;
  if (query.isError)
    return (
      <p role="alert" className={styles.status}>
        {t('jobs.error')}
      </p>
    );
  // La clave reinicia el formulario cuando cambia de quién es el perfil (dueño, visitante o autor).
  const source = session ? 'owner' : mine ? 'mine' : 'author';
  return <ProfileForm key={source} settings={query.data} session={session} mine={mine} hasCvVector={hasCvVector} onApplied={onApplied} />;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'rescoring'; left: number }
  | { kind: 'done' }
  | { kind: 'applied' }
  | { kind: 'error'; message: 'profile.saveError' | 'profile.reloadError' };

type CvState = { kind: 'idle' } | { kind: 'reading' } | { kind: 'found'; skills: string[] } | { kind: 'error'; message: string };

type AiState = { kind: 'idle' } | { kind: 'loading'; percent: number } | { kind: 'ready'; vector: string } | { kind: 'error' };

type FormProps = { settings: SettingsResponse; session: Session | null; mine: Profile | null; hasCvVector: boolean; onApplied?: () => void };

function ProfileForm({ settings, session, mine, hasCvVector, onApplied }: FormProps) {
  const { t } = useTranslation();
  const owner = Boolean(session);
  const client = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  // El texto del CV solo vive en memoria mientras se edita: sirve para calcular su vector si el visitante lo pide.
  const [cvText, setCvText] = useState<string | null>(null);
  const [ai, setAi] = useState<AiState>({ kind: 'idle' });
  const [cv, setCv] = useState<CvState>({ kind: 'idle' });
  const save = useSaveProfile(session?.access);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ defaultValues: toForm(owner ? settings.profile : (mine ?? settings.profile)) });
  const skills = useFieldArray({ control, name: 'skills' });
  const watchedSkills = useWatch({ control, name: 'skills' });

  // Cuenta regresiva mientras el collector vuelve a puntuar; al terminar se recargan las ofertas.
  // Se mide contra el reloj: Chrome frena los temporizadores encadenados en pestañas de fondo.
  const rescoring = phase.kind === 'rescoring';
  useEffect(() => {
    if (!rescoring) return;
    const until = Date.now() + RESCORE_SECONDS * 1000;
    const tick = setInterval(() => setPhase({ kind: 'rescoring', left: Math.max(0, Math.ceil((until - Date.now()) / 1000)) }), 1000);
    const done = setTimeout(() => {
      clearInterval(tick);
      client
        .refetchQueries({ queryKey: ['jobs'] }, { throwOnError: true })
        .then(() => setPhase({ kind: 'done' }))
        .catch(() => setPhase({ kind: 'error', message: 'profile.reloadError' }));
    }, RESCORE_SECONDS * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, [rescoring, client]);

  // Un visitante guarda su perfil en el navegador y las ofertas se puntúan ahí mismo, sin esperar al collector.
  function applyLocally(values: FormValues) {
    const result = validateProfile(fromForm(values));
    if ('errors' in result) return setServerErrors(result.errors);
    // Si se cargó un CV en esta edición, su vector reemplaza al anterior (o lo borra si no se calculó).
    setMyProfile(result.profile, cvText === null ? undefined : ai.kind === 'ready' ? ai.vector : null);
    reset(toForm(result.profile));
    setPhase({ kind: 'applied' });
    onApplied?.();
  }

  async function onCv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCv({ kind: 'reading' });
    try {
      const text = await readCv(file);
      const { profile, found } = profileFromCv(text, fromForm(getValues()));
      setCvText(text);
      setAi({ kind: 'idle' });
      if (!found.length) return setCv({ kind: 'error', message: 'cv.nothing' });
      // keepDefaultValues: el formulario queda con cambios sin guardar y la persona revisa antes de aplicar.
      reset(toForm(profile), { keepDefaultValues: true });
      setPhase({ kind: 'idle' });
      setCv({ kind: 'found', skills: found });
    } catch (error) {
      setCv({ kind: 'error', message: error instanceof Error && error.message === 'cv.unsupported' ? 'cv.unsupported' : 'cv.unreadable' });
    }
  }

  async function onAffinity() {
    if (!cvText) return;
    setAi({ kind: 'loading', percent: 0 });
    try {
      setAi({ kind: 'ready', vector: await embedCv(cvText, (percent) => setAi({ kind: 'loading', percent })) });
    } catch {
      setAi({ kind: 'error' });
    }
  }

  async function onSubmit(values: FormValues) {
    setServerErrors([]);
    if (!session) return applyLocally(values);
    try {
      const { profile } = await save.mutateAsync(fromForm(values));
      reset(toForm(profile));
      setPhase({ kind: 'rescoring', left: RESCORE_SECONDS });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return login();
      if (error instanceof ApiError && error.status === 400 && error.errors.length) setServerErrors(error.errors);
      else setPhase({ kind: 'error', message: 'profile.saveError' });
    }
  }

  const busy = save.isPending || phase.kind === 'rescoring';
  const range = (min: number, max: number) => ({
    valueAsNumber: true,
    required: t('profile.required'),
    min: { value: min, message: t('profile.range', { min, max }) },
    max: { value: max, message: t('profile.range', { min, max }) },
  });

  const status =
    phase.kind === 'rescoring'
      ? t('profile.rescoring', { seconds: phase.left })
      : phase.kind === 'done'
        ? t('profile.done')
        : phase.kind === 'applied'
          ? t('profile.applied')
        : phase.kind === 'error'
          ? t(phase.message)
          : save.isPending
            ? t('profile.saving')
            : isDirty
              ? t('profile.unsaved')
              : '';

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className={styles.intro}>
        <div className={styles.introCopy}>
          <p className={`${styles.introKicker} mono`}>{t(owner ? 'profile.kickerOwner' : mine ? 'profile.kickerMine' : 'profile.kickerAuthor')}</p>
          <p className={styles.introText}>{t(owner ? 'profile.introOwner' : mine ? 'profile.introMine' : 'profile.introAuthor')}</p>
        </div>
        <div className={styles.cv}>
          <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onCv} />
          <button type="button" className="btn" disabled={cv.kind === 'reading'} onClick={() => fileInput.current?.click()}>
            <UploadIcon /> {t(cv.kind === 'reading' ? 'cv.reading' : 'cv.upload')}
          </button>
          <p className={styles.cvHint}>{t('cv.hint')}</p>
          {!owner && mine && (
            <button type="button" className="link-button" onClick={() => setMyProfile(null)}>
              {t('lens.backToAuthor')}
            </button>
          )}
        </div>
        <div className={styles.cvResult} role="status" aria-live="polite">
          {cv.kind === 'found' && (
            <>
              <p>{t('cv.found', { count: cv.skills.length })}</p>
              <ul className={styles.found}>
                {cv.skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            </>
          )}
          {cv.kind === 'error' && <p className={styles.error}>{t(cv.message)}</p>}
        </div>
        {!owner && (cvText || hasCvVector) && (
          <div className={styles.ai}>
            <span className={`${styles.aiBadge} mono`}>IA</span>
            <div className={styles.aiCopy}>
              <p className={styles.aiTitle}>{t('ai.title')}</p>
              <p className={styles.aiText} role="status" aria-live="polite">
                {ai.kind === 'loading'
                  ? t('ai.loading', { percent: ai.percent })
                  : ai.kind === 'ready'
                    ? t('ai.ready')
                    : ai.kind === 'error'
                      ? t('ai.error')
                      : cvText
                        ? t('ai.offer', { mb: EMBEDDING_DOWNLOAD_MB })
                        : t('ai.active')}
              </p>
              {ai.kind === 'loading' && (
                <span className={styles.aiBar} aria-hidden="true">
                  <span style={{ transform: `scaleX(${ai.percent / 100})` }} />
                </span>
              )}
            </div>
            {cvText && (ai.kind === 'idle' || ai.kind === 'error') && (
              <button type="button" className="btn btn-ghost btn-small" onClick={onAffinity}>
                {t('ai.compute')}
              </button>
            )}
            {!cvText && hasCvVector && mine && (
              <button type="button" className="link-button" onClick={() => setMyProfile(mine, null)}>
                {t('ai.remove')}
              </button>
            )}
          </div>
        )}
      </div>

      <div className={styles.sections}>
        <Section index="01" title={t('profile.skills')} help={t('profile.skillsHelp')}>
          <div className={styles.skills} role="table" aria-label={t('profile.skills')}>
            <div className={`${styles.skillRow} ${styles.skillHead}`} role="row">
              <span role="columnheader">{t('profile.name')}</span>
              <span role="columnheader">{t('profile.keywords')}</span>
              <span role="columnheader">{t('profile.points')}</span>
              <span role="columnheader" className="sr-only" />
            </div>
            {skills.fields.map((field, i) => {
              const points = Number(watchedSkills?.[i]?.points) || 0;
              const rowErrors = errors.skills?.[i];
              return (
                <div key={field.id} className={styles.skillRow} role="row">
                  <span role="cell">
                    <input
                      className="input"
                      aria-label={t('profile.name')}
                      aria-invalid={Boolean(rowErrors?.name)}
                      maxLength={40}
                      {...register(`skills.${i}.name`, { required: true })}
                    />
                  </span>
                  <span role="cell">
                    <input
                      className="input"
                      aria-label={t('profile.keywords')}
                      aria-invalid={Boolean(rowErrors?.keywords)}
                      {...register(`skills.${i}.keywords`, { required: true })}
                    />
                  </span>
                  <span role="cell" className={styles.points}>
                    <input
                      className="input mono"
                      type="number"
                      aria-label={t('profile.points')}
                      aria-invalid={Boolean(rowErrors?.points)}
                      {...register(`skills.${i}.points`, range(-50, 50))}
                    />
                    <span
                      className={styles.weight}
                      data-sign={points < 0 ? 'neg' : 'pos'}
                      style={{ '--w': Math.min(Math.abs(points), 50) / 50 } as CSSProperties}
                      aria-hidden="true"
                    />
                  </span>
                  <span role="cell">
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={t('profile.remove', { name: watchedSkills?.[i]?.name || i + 1 })}
                      onClick={() => skills.remove(i)}
                    >
                      <CloseIcon />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
          <button type="button" className={`btn btn-ghost btn-small ${styles.add}`} onClick={() => skills.append({ name: '', keywords: '', points: 5 })}>
            <PlusIcon /> {t('profile.addSkill')}
          </button>
        </Section>

        <Section index="02" title={t(owner ? 'profile.alerts' : 'profile.alertsLocal')} help={t(owner ? 'profile.alertsHelp' : 'profile.alertsHelpLocal')}>
          <div className={styles.alerts}>
            <label className="field">
              <span>{t(owner ? 'profile.threshold' : 'profile.thresholdLocal')}</span>
              <input className="input mono" type="number" aria-invalid={Boolean(errors.threshold)} {...register('threshold', range(0, 100))} />
              {errors.threshold && <small className={styles.error}>{errors.threshold.message}</small>}
            </label>
            <label className="field">
              <span>{t('profile.onsite')}</span>
              <input className="input" placeholder="Colombia" {...register('onsiteCountries')} />
              <small className={styles.help}>{t('profile.onsiteHelp')}</small>
            </label>
            <label className={styles.check}>
              <input type="checkbox" {...register('penalizeAdvancedEnglish')} />
              {t('profile.english')}
            </label>
          </div>
        </Section>

        <Section index="03" title={t('profile.categories')} help={t(owner ? 'profile.categoriesHelp' : 'profile.categoriesHelpLocal')}>
          <div className={styles.categories}>
            {Object.entries(settings.categories).map(([slug, name]) => (
              <label key={slug} className="chip">
                <input type="checkbox" value={slug} {...register('categories', { validate: (v) => v.length > 0 || t('profile.oneCategory') })} />
                {t(`categories.${slug}`, { defaultValue: name })}
              </label>
            ))}
          </div>
          {errors.categories && <small className={styles.error}>{errors.categories.message}</small>}
        </Section>
      </div>

      <div className={styles.saveBar}>
          {phase.kind === 'rescoring' && <span className={styles.progress} style={{ animationDuration: `${RESCORE_SECONDS}s` }} aria-hidden="true" />}
          <div className={styles.saveInner}>
            <div role="status" aria-live="polite" className={styles.status}>
              {status}
              {serverErrors.length > 0 && (
                <ul role="alert" className={styles.serverErrors}>
                  {serverErrors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
            <button type="submit" className="btn" disabled={busy || ai.kind === 'loading' || (!isDirty && ai.kind !== 'ready' && (owner || Boolean(mine)))}>
              {t(owner ? 'profile.save' : 'profile.apply')}
            </button>
          </div>
      </div>
    </form>
  );
}

function Section({ index, title, help, children }: { index: string; title: string; help: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <header className={styles.sectionHead}>
        <span className={`${styles.index} mono`}>{index}</span>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <p className={styles.help}>{help}</p>
      </header>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}
