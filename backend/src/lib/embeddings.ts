// Afinidad semántica entre un CV y las ofertas. Este archivo no depende de Node ni del navegador:
// lo usan el embedder (Lambda) y el panel, así los dos codifican y comparan los vectores igual.
import type { Job } from './normalize.ts';

export const EMBEDDING_MODEL = 'Xenova/multilingual-e5-small';
export const EMBEDDING_DIMS = 384;
export const EMBEDDINGS_KEY = 'data/embeddings.json';
export const MAX_AFFINITY_POINTS = 20;
// Los vectores están normalizados (valores entre -1 y 1): en int8 ocupan 4 veces menos y la similitud apenas cambia.
const SCALE = 127;

export type EmbeddingsFile = { model: string; dims: number; updatedAt: string; vectors: Record<string, string> };

// El modelo e5 espera estos prefijos. Título y comienzo de la oferta: con el texto completo el sentido se diluye.
export const passageText = (job: Pick<Job, 'title' | 'text'>) => `passage: ${job.title}. ${job.text.slice(0, 600)}`;
export const queryText = (cv: string) => `query: ${cv.slice(0, 2000)}`;

export function encodeVector(vector: ArrayLike<number>): string {
  let binary = '';
  for (let i = 0; i < vector.length; i++) binary += String.fromCharCode(Math.max(-SCALE, Math.min(SCALE, Math.round(vector[i] * SCALE))) & 0xff);
  return btoa(binary);
}

export function decodeVector(encoded: string): Int8Array {
  const binary = atob(encoded);
  const out = new Int8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i) << 24 >> 24;
  return out;
}

export function similarity(a: Int8Array, b: Int8Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum / (SCALE * SCALE);
}

// La similitud de e5 se concentra en un rango estrecho (0,80 a 0,92) que cambia con cada CV.
// Por eso los puntos son relativos a las demás ofertas: la mediana o menos suma 0 y el 5 % más afín suma el máximo.
export function affinityPoints(cv: Int8Array, vectors: Record<string, string>): Map<string, number> {
  const sims = Object.entries(vectors).map(([id, v]) => [id, similarity(cv, decodeVector(v))] as const);
  const sorted = sims.map(([, s]) => s).sort((x, y) => x - y);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const median = at(0.5);
  const top = at(0.95);
  const span = top - median || 1;
  return new Map(sims.map(([id, s]) => [id, Math.round(Math.max(0, Math.min(1, (s - median) / span)) * MAX_AFFINITY_POINTS)]));
}
