import { fetchJobs } from '../../lib/getonbrd.ts';
import { dedupeById, normalize } from '../../lib/normalize.ts';
import { scoreJob } from '../../lib/score.ts';
import { buildSnapshot, getProfile, getStoredIds, markSeen, saveSnapshot } from '../../lib/store.ts';
import { buildMessages, sendTelegram } from '../../lib/telegram.ts';

export async function handler() {
  const started = Date.now();
  const profile = await getProfile();
  const jobs = dedupeById((await fetchJobs(profile.categories)).map(normalize)).map((job) => ({ ...job, ...scoreJob(job, profile) }));

  const storedIds = await getStoredIds();
  const fresh = jobs.filter((job) => !storedIds.has(job.id));
  const matches = fresh.filter((job) => job.score >= profile.threshold).sort((a, b) => b.score - a.score);

  // Se avisa antes de guardar: si Telegram falla, las ofertas siguen siendo nuevas en la próxima ejecución.
  if (matches.length) await sendTelegram(buildMessages(matches, process.env.PANEL_URL));
  await markSeen(fresh.map((job) => job.id));
  const snapshot = buildSnapshot(jobs, new Date());
  await saveSnapshot(snapshot);

  const summary = { received: jobs.length, new: fresh.length, notified: matches.length, inPanel: snapshot.jobs.length, durationMs: Date.now() - started };
  console.log(JSON.stringify(summary));
  return summary;
}
