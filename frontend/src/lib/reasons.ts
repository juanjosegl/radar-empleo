// El backend guarda los motivos del puntaje en español, por ejemplo "100% remota (+20)".
// Aquí se separan los puntos y se reconoce cada motivo para traducirlo con i18n.
export type Reason = { key?: string; vars: Record<string, string>; raw: string; points: number | null };

const PATTERNS: [RegExp, string, ...string[]][] = [
  [/^Stack: (.+)$/, 'reason.stack', 'skills'],
  [/^El título coincide con el perfil$/, 'reason.title'],
  [/^Publicada en español$/, 'reason.spanish'],
  [/^Publicada en inglés$/, 'reason.english'],
  [/^Pide inglés B2 o superior$/, 'reason.advancedEnglish'],
  [/^100% remota$/, 'reason.remote'],
  [/^Remota dentro de un país$/, 'reason.remoteLocal'],
  [/^Abierta a tu país o a LATAM$/, 'reason.openRegion'],
  [/^Presencial o híbrida en (.+)$/, 'reason.onsite', 'places'],
  [/^Afinidad con tu CV$/, 'reason.affinity'],
];

export function parseReason(text: string): Reason {
  const match = text.match(/^(.*?)\s*\(([+-]?\d+)\)$/);
  const label = match ? match[1] : text;
  const points = match ? Number(match[2]) : null;
  for (const [pattern, key, ...names] of PATTERNS) {
    const m = label.match(pattern);
    if (m) return { key, vars: Object.fromEntries(names.map((name, i) => [name, m[i + 1]])), raw: label, points };
  }
  return { vars: {}, raw: label, points };
}
