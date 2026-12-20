import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { ALL_CATEGORIES, fetchCategoryJobs } from '../../lib/getonbrd.ts';
import { mergeByCategory, normalize, type Job } from '../../lib/normalize.ts';
import { buildPublicFile, publishJobs } from '../../lib/publish.ts';
import { scoreJob } from '../../lib/score.ts';
import { buildSnapshot, getProfile, getStoredIds, markSeen, saveSnapshot } from '../../lib/store.ts';
import { buildMessages, sendTelegram } from '../../lib/telegram.ts';

export async function handler() {
  const started = Date.now();
  const profile = await getProfile();

  // Se recorren todas las categorías: el panel público deja a cualquiera puntuar las ofertas con su propio perfil.
  const entries: { category: string; job: Job }[] = [];
  for (const category of Object.keys(ALL_CATEGORIES)) {
    for (const raw of await fetchCategoryJobs(category)) entries.push({ category, job: normalize(raw) });
  }
  const all = mergeByCategory(entries);

  // El perfil del dueño solo mira sus categorías, como antes.
  const jobs = all.filter((job) => job.categories.some((c) => profile.categories.includes(c))).map(({ categories, ...job }) => ({ ...job, ...scoreJob(job, profile) }));

  const storedIds = await getStoredIds();
  const fresh = jobs.filter((job) => !storedIds.has(job.id));
  const matches = fresh.filter((job) => job.score >= profile.threshold).sort((a, b) => b.score - a.score);

  // Se avisa antes de guardar: si Telegram falla, las ofertas siguen siendo nuevas en la próxima ejecución.
  if (matches.length) await sendTelegram(buildMessages(matches, process.env.PANEL_URL));
  await markSeen(fresh.map((job) => job.id));
  const now = new Date();
  const snapshot = buildSnapshot(jobs, now);
  await saveSnapshot(snapshot);
  await publishJobs(buildPublicFile(all, now));
  // El embedder corre aparte: si falla, los avisos y el panel siguen funcionando sin afinidad.
  if (process.env.EMBEDDER_FUNCTION) {
    await new LambdaClient({})
      .send(new InvokeCommand({ FunctionName: process.env.EMBEDDER_FUNCTION, InvocationType: 'Event' }))
      .catch((error: unknown) => console.error('No se pudo invocar el embedder', error));
  }

  const summary = { received: all.length, inProfile: jobs.length, new: fresh.length, notified: matches.length, inPanel: snapshot.jobs.length, durationMs: Date.now() - started };
  console.log(JSON.stringify(summary));
  return summary;
}
