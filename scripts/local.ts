// Ejecuta la recolección y la puntuación en local, sin AWS: npm run local
import { fetchJobs } from '../src/lib/getonbrd.ts';
import { dedupeById, normalize } from '../src/lib/normalize.ts';
import { DEFAULT_PROFILE, scoreJob } from '../src/lib/score.ts';

const NOTIFY_THRESHOLD = DEFAULT_PROFILE.threshold;

const started = Date.now();
const raw = await fetchJobs(DEFAULT_PROFILE.categories);
const jobs = dedupeById(raw.map(normalize));
const scored = jobs.map((job) => ({ job, ...scoreJob(job) })).sort((a, b) => b.score - a.score);
const matches = scored.filter((s) => s.score >= NOTIFY_THRESHOLD);

console.log(`${raw.length} ofertas recibidas, ${jobs.length} únicas, ${matches.length} con puntaje >= ${NOTIFY_THRESHOLD} (${Date.now() - started} ms)\n`);
for (const { job, score, reasons } of matches) {
  console.log(`[${score}] ${job.title} - ${job.company}`);
  console.log(`  ${reasons.join(' | ')}`);
  console.log(`  ${job.url}\n`);
}
console.log('Fuente: Get on Board (https://www.getonbrd.com)');
