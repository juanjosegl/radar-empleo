import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { ALL_CATEGORIES } from '../../lib/getonbrd.ts';
import { getProfile, getSnapshot, saveProfile, type Snapshot } from '../../lib/store.ts';
import { validateProfile } from '../../lib/validate.ts';

// Evento de HTTP API (payload 2.0), solo los campos que usamos.
type Event = { routeKey: string; queryStringParameters?: Record<string, string | undefined>; body?: string; isBase64Encoded?: boolean };

// Términos de Get on Board: no mostrar datos con más de 24 h sin refrescar.
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_CACHE_MS = 60 * 1000;
const SOURCE = { name: 'Get on Board', url: 'https://www.getonbrd.com' };

const lambda = new LambdaClient({});

const json = (statusCode: number, body: unknown, cacheSeconds = 0) => ({
  statusCode,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-store' },
  body: JSON.stringify(body),
});

export function filterJobs(snapshot: Snapshot | undefined, params: Record<string, string | undefined>, now: Date) {
  const minScore = params.minScore === undefined ? 0 : Number(params.minScore);
  const since = params.since === undefined ? 0 : Date.parse(params.since);
  if (!Number.isInteger(minScore) || minScore < 0 || minScore > 100) return { error: 'minScore debe ser un entero entre 0 y 100' };
  if (Number.isNaN(since)) return { error: 'since debe ser una fecha ISO 8601, por ejemplo 2026-12-01' };

  if (!snapshot) return { updatedAt: null, stale: true, source: SOURCE, jobs: [] };
  const stale = now.getTime() - Date.parse(snapshot.updatedAt) > STALE_AFTER_MS;
  const jobs = stale ? [] : snapshot.jobs.filter((job) => job.score >= minScore && Date.parse(job.publishedAt) >= since);
  return { updatedAt: snapshot.updatedAt, stale, source: SOURCE, jobs };
}

// El snapshot pesa cientos de KB: se guarda un minuto en memoria para no gastar capacidad de lectura en cada visita.
let cached: { at: number; snapshot: Snapshot | undefined } | undefined;
async function cachedSnapshot() {
  if (!cached || Date.now() - cached.at > SNAPSHOT_CACHE_MS) cached = { at: Date.now(), snapshot: await getSnapshot() };
  return cached.snapshot;
}

async function putSettings(event: Event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '');
  if (raw.length > 50_000) return json(413, { errors: ['El perfil es demasiado grande'] });
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return json(400, { errors: ['El cuerpo no es JSON válido'] });
  }
  const result = validateProfile(input);
  if ('errors' in result) return json(400, result);

  await saveProfile(result.profile);
  // Vuelve a puntuar con el perfil nuevo sin esperar las 2 horas del Scheduler.
  // shortcut: dos guardados seguidos lanzan collectors en paralelo y podrían repetir un aviso de Telegram; el panel bloquea el botón mientras tanto. Si llega a pasar, usar un candado en DynamoDB.
  await lambda.send(new InvokeCommand({ FunctionName: process.env.COLLECTOR_FUNCTION, InvocationType: 'Event' }));
  cached = undefined;
  return json(200, { profile: result.profile, refreshing: true });
}

export async function handler(event: Event) {
  switch (event.routeKey) {
    case 'GET /jobs': {
      const result = filterJobs(await cachedSnapshot(), event.queryStringParameters ?? {}, new Date());
      return 'error' in result ? json(400, { errors: [result.error] }) : json(200, result, 300);
    }
    case 'GET /settings':
      return json(200, { profile: await getProfile(), categories: ALL_CATEGORIES });
    case 'PUT /settings':
      return putSettings(event);
    default:
      return json(404, { errors: ['Ruta no encontrada'] });
  }
}
