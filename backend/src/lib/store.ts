import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, paginateQuery } from '@aws-sdk/lib-dynamodb';
import type { PanelJob } from '../contract.ts';
import { DEFAULT_PROFILE, type Profile, type ScoredJob } from './score.ts';

// Una sola tabla:
//   pk = "JOB",      sk = id de la oferta -> marca de "ya vista" para no avisar dos veces; expira a los 30 días
//   pk = "SNAPSHOT", sk = "latest"        -> ofertas publicadas en la última ejecución, ya puntuadas (lo que lee el panel)
//   pk = "SETTINGS", sk = "profile"       -> perfil de búsqueda editable desde el panel
const TTL_DAYS = 30;
// DynamoDB admite ítems de hasta 400 KB; se deja margen para el resto de atributos.
const MAX_SNAPSHOT_BYTES = 350_000;

export type { PanelJob };
export type Snapshot = { updatedAt: string; jobs: PanelJob[] };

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

export function seenItem(id: string, now: Date) {
  return { pk: 'JOB', sk: id, firstSeenAt: now.toISOString(), expiresAt: Math.floor(now.getTime() / 1000) + TTL_DAYS * 24 * 60 * 60 };
}

export async function markSeen(ids: string[], now = new Date()): Promise<void> {
  for (let i = 0; i < ids.length; i += 25) {
    let requests = ids.slice(i, i + 25).map((id) => ({ PutRequest: { Item: seenItem(id, now) } }));
    // Con capacidad aprovisionada, DynamoDB puede devolver escrituras sin procesar: se reintentan con espera.
    for (let attempt = 0; requests.length; attempt++) {
      if (attempt === 5) throw new Error(`${requests.length} ofertas sin guardar tras 5 intentos`);
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 200));
      const res = await db.send(new BatchWriteCommand({ RequestItems: { [table()]: requests } }));
      requests = (res.UnprocessedItems?.[table()] ?? []) as typeof requests;
    }
  }
}

// Ofertas para el panel: sin el texto completo, mejor puntaje primero y recortadas si no caben en un ítem.
export function buildSnapshot(jobs: ScoredJob[], now: Date): Snapshot {
  const panelJobs: PanelJob[] = jobs
    .filter((job) => job.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ text, ...job }) => job);
  // shortcut: se descartan las de menor puntaje si el snapshot supera 350 KB; pasar a un ítem por oferta si Get on Board crece mucho.
  while (panelJobs.length && Buffer.byteLength(JSON.stringify(panelJobs)) > MAX_SNAPSHOT_BYTES) panelJobs.pop();
  return { updatedAt: now.toISOString(), jobs: panelJobs };
}

export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  await db.send(new PutCommand({ TableName: table(), Item: { pk: 'SNAPSHOT', sk: 'latest', ...snapshot } }));
}

export async function getSnapshot(): Promise<Snapshot | undefined> {
  const res = await db.send(new GetCommand({ TableName: table(), Key: { pk: 'SNAPSHOT', sk: 'latest' } }));
  return res.Item?.jobs ? { updatedAt: res.Item.updatedAt, jobs: res.Item.jobs } : undefined;
}

export async function getProfile(): Promise<Profile> {
  const res = await db.send(new GetCommand({ TableName: table(), Key: { pk: 'SETTINGS', sk: 'profile' } }));
  return (res.Item?.profile as Profile) ?? DEFAULT_PROFILE;
}

export async function saveProfile(profile: Profile): Promise<void> {
  await db.send(new PutCommand({ TableName: table(), Item: { pk: 'SETTINGS', sk: 'profile', profile, updatedAt: new Date().toISOString() } }));
}
