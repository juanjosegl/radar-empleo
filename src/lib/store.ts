import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, PutCommand, paginateQuery } from '@aws-sdk/lib-dynamodb';
import type { ScoredJob } from './score.ts';

// Una sola tabla:
//   pk = "JOB",      sk = id de la oferta -> una oferta vista, expira 30 días después de verla por primera vez
//   pk = "SNAPSHOT", sk = "latest"        -> ids publicados en la última ejecución (el panel solo muestra esos)
const TTL_DAYS = 30;

// Reintentos adaptativos: el SDK frena solo cuando la capacidad aprovisionada se agota (por ejemplo, en la primera carga).
const client = new DynamoDBClient({ retryMode: 'adaptive', maxAttempts: 10 });
const db = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
const table = () => process.env.TABLE_NAME!;

export async function getStoredIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  const pages = paginateQuery(
    { client: db },
    { TableName: table(), KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': 'JOB' }, ProjectionExpression: 'sk' },
  );
  for await (const page of pages) for (const item of page.Items ?? []) ids.add(item.sk);
  return ids;
}

export function toItem(job: ScoredJob, now: Date) {
  const { text, ...stored } = job; // el texto completo solo sirve para puntuar y ocuparía capacidad
  return {
    pk: 'JOB',
    sk: job.id,
    ...stored,
    firstSeenAt: now.toISOString(),
    expiresAt: Math.floor(now.getTime() / 1000) + TTL_DAYS * 24 * 60 * 60,
  };
}

export async function saveJobs(jobs: ScoredJob[], now = new Date()): Promise<void> {
  for (let i = 0; i < jobs.length; i += 25) {
    let requests = jobs.slice(i, i + 25).map((job) => ({ PutRequest: { Item: toItem(job, now) } }));
    // Con capacidad aprovisionada, DynamoDB puede devolver escrituras sin procesar: se reintentan con espera.
    for (let attempt = 0; requests.length; attempt++) {
      if (attempt === 5) throw new Error(`${requests.length} ofertas sin guardar tras 5 intentos`);
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 200));
      const res = await db.send(new BatchWriteCommand({ RequestItems: { [table()]: requests } }));
      requests = (res.UnprocessedItems?.[table()] ?? []) as typeof requests;
    }
  }
}

export async function saveSnapshot(ids: string[], now = new Date()): Promise<void> {
  await db.send(new PutCommand({ TableName: table(), Item: { pk: 'SNAPSHOT', sk: 'latest', ids, updatedAt: now.toISOString() } }));
}
