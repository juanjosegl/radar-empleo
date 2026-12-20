import { GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Context } from 'aws-lambda';
import type { PublicJobsFile } from '../../contract.ts';
import { EMBEDDING_DIMS, EMBEDDING_MODEL, EMBEDDINGS_KEY, type EmbeddingsFile, encodeVector, passageText } from '../../lib/embeddings.ts';
import { PUBLIC_JOBS_KEY } from '../../lib/publish.ts';

const s3 = new S3Client({});
const BATCH = 16;
const SAFETY_MS = 30_000; // margen para escribir el archivo antes del timeout

type Extractor = (texts: string[], options: { pooling: 'mean'; normalize: true }) => Promise<{ tolist(): number[][] }>;
let extractor: Promise<Extractor> | undefined;

// transformers.js y onnxruntime viven en una capa de Lambda (/opt): los imports ESM no buscan en NODE_PATH,
// así que se cargan por ruta. El modelo se descarga de Hugging Face a /tmp en cada arranque en frío.
function loadExtractor(): Promise<Extractor> {
  return (extractor ??= (async () => {
    const lib = await import(process.env.TRANSFORMERS_MODULE ?? '@huggingface/transformers');
    lib.env.cacheDir = '/tmp/models';
    return (await lib.pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: 'q8' })) as unknown as Extractor;
  })());
}

async function readJson<T>(key: string): Promise<T | undefined> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: process.env.SITE_BUCKET, Key: key }));
    return JSON.parse(await res.Body!.transformToString()) as T;
  } catch (error) {
    if (error instanceof NoSuchKey) return undefined;
    throw error;
  }
}

// Calcula el vector solo de las ofertas nuevas y descarta las que ya no están. Si no alcanza el tiempo,
// guarda lo avanzado: la siguiente ejecución (2 horas después) sigue donde quedó.
export async function handler(_event: unknown, context: Context) {
  const started = Date.now();
  const jobs = await readJson<PublicJobsFile>(PUBLIC_JOBS_KEY);
  if (!jobs) return { skipped: 'sin ofertas publicadas' };
  const previous = await readJson<EmbeddingsFile>(EMBEDDINGS_KEY);
  const known = previous?.model === EMBEDDING_MODEL ? previous.vectors : {};

  const vectors: Record<string, string> = {};
  for (const job of jobs.jobs) if (known[job.id]) vectors[job.id] = known[job.id];
  const missing = jobs.jobs.filter((job) => !vectors[job.id]);

  let embedded = 0;
  if (missing.length) {
    const embed = await loadExtractor();
    for (let i = 0; i < missing.length && context.getRemainingTimeInMillis() > SAFETY_MS; i += BATCH) {
      const batch = missing.slice(i, i + BATCH);
      const output = (await embed(batch.map(passageText), { pooling: 'mean', normalize: true })).tolist();
      batch.forEach((job, j) => (vectors[job.id] = encodeVector(output[j])));
      embedded += batch.length;
    }
  }

  const file: EmbeddingsFile = { model: EMBEDDING_MODEL, dims: EMBEDDING_DIMS, updatedAt: new Date().toISOString(), vectors };
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.SITE_BUCKET,
      Key: EMBEDDINGS_KEY,
      Body: JSON.stringify(file),
      ContentType: 'application/json; charset=utf-8',
      CacheControl: 'public, max-age=300',
    }),
  );

  const summary = { jobs: jobs.jobs.length, reused: jobs.jobs.length - missing.length, embedded, pending: missing.length - embedded, durationMs: Date.now() - started };
  console.log(JSON.stringify(summary));
  return summary;
}
