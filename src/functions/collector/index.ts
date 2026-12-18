import { fetchJobs } from '../../lib/getonbrd.ts';
import { dedupeById, normalize } from '../../lib/normalize.ts';
import { NOTIFY_THRESHOLD, scoreJob } from '../../lib/score.ts';
import { getStoredIds, saveJobs, saveSnapshot } from '../../lib/store.ts';
import { buildMessages, sendTelegram } from '../../lib/telegram.ts';

export async function handler() {
  const started = Date.now();
  const jobs = dedupeById((await fetchJobs()).map(normalize)).map((job) => ({ ...job, ...scoreJob(job) }));

  const storedIds = await getStoredIds();
  const fresh = jobs.filter((job) => !storedIds.has(job.id));
  const matches = fresh.filter((job) => job.score >= NOTIFY_THRESHOLD).sort((a, b) => b.score - a.score);

  // Se avisa antes de guardar: si Telegram falla, las ofertas siguen siendo nuevas en la próxima ejecución.
  if (matches.length) await sendTelegram(buildMessages(matches));
  await saveJobs(fresh);
  await saveSnapshot(jobs.map((job) => job.id));

  const summary = { received: jobs.length, new: fresh.length, notified: matches.length, durationMs: Date.now() - started };
  console.log(JSON.stringify(summary));
  return summary;
}
