// Sustituto de transformers.js para las pruebas: vectores deterministas sin descargar el modelo.
export const env: { cacheDir?: string } = {};
export const calls: string[][] = [];

export async function pipeline() {
  return async (texts: string[]) => {
    calls.push(texts);
    return { tolist: () => texts.map((t) => Array.from({ length: 384 }, (_, i) => (i === t.length % 384 ? 1 : 0))) };
  };
}
