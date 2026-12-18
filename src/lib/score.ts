import type { Job } from './normalize.ts';

export const NOTIFY_THRESHOLD = 60;

// Límites de palabra con Unicode: \b de JavaScript no entiende tildes ni ñ.
const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, 'iu');

// 10 puntos: lo que uso a diario. 5 puntos: lo que conozco o complementa el perfil.
const SKILLS: [name: string, pattern: RegExp, points: number][] = [
  ['NestJS', word('nest\\.?js'), 10],
  ['Laravel', word('laravel'), 10],
  ['Vue', word('vue(\\.?js)?'), 10],
  ['React', word('react(\\.?js)?'), 10],
  ['Next.js', word('next\\.?js'), 10],
  ['TypeScript', word('typescript'), 10],
  ['Node', word('node(\\.?js)?'), 10],
  ['PostgreSQL', word('postgres(ql)?'), 10],
  ['QA', word('qa|testing|pruebas automatizadas|automatizaci[oó]n de pruebas'), 5],
  ['Playwright', word('playwright'), 5],
  ['n8n', word('n8n'), 5],
  ['IA', word('ia|ai|inteligencia artificial|llms?'), 5],
  ['Python', word('python'), 5],
  ['Java', word('java'), 5],
  ['Angular', word('angular'), 5],
];
const MAX_STACK_POINTS = 50;

const ADVANCED_ENGLISH = [
  /ingl[eé]s[^.;]{0,40}?(\b(b2|c1|c2)\b|avanzado|fluido|fluidez|intermedio[\s-]+avanzado|nativo)/iu,
  /(\b(b2|c1|c2)\b|avanzado|fluido)[^.;]{0,15}?ingl[eé]s/iu,
  /english[^.;]{0,40}?(\b(b2|c1|c2)\b|advanced|fluent|fluency|proficien|upper[\s-]intermediate|native)/iu,
  /(advanced|fluent|proficient|upper[\s-]intermediate|native)[^.;]{0,15}?english/iu,
];

const MENTIONS_COLOMBIA_OR_LATAM = word('colombia|latam|latinoam[eé]rica|am[eé]rica latina');

export type Score = { score: number; reasons: string[] };
export type ScoredJob = Job & Score;

export function scoreJob(job: Job): Score {
  const reasons: string[] = [];
  let score = 0;

  const matched = SKILLS.filter(([, pattern]) => pattern.test(job.text));
  const stackPoints = Math.min(MAX_STACK_POINTS, matched.reduce((sum, [, , points]) => sum + points, 0));
  if (matched.length) {
    score += stackPoints;
    reasons.push(`Stack: ${matched.map(([name]) => name).join(', ')} (+${stackPoints})`);
  }

  if (/full[\s-]?stack/i.test(job.title) || matched.some(([, pattern]) => pattern.test(job.title))) {
    score += 10;
    reasons.push('El título coincide con el perfil (+10)');
  }

  if (job.lang === 'es') {
    score += 15;
    reasons.push('Publicada en español (+15)');
  } else if (job.lang === 'en') {
    score -= 15;
    reasons.push('Publicada en inglés (-15)');
  } else {
    score += 5; // casi todas las ofertas sin idioma declarado en Get on Board están en español
  }

  if (ADVANCED_ENGLISH.some((pattern) => pattern.test(job.text))) {
    score -= 25;
    reasons.push('Pide inglés B2 o superior (-25)');
  }

  if (job.modality === 'fully_remote') {
    score += 20;
    reasons.push('100% remota (+20)');
  } else if (job.modality === 'remote_local') {
    score += 10;
    reasons.push('Remota dentro de un país (+10)');
    if (MENTIONS_COLOMBIA_OR_LATAM.test(job.text)) {
      score += 10;
      reasons.push('Menciona Colombia o LATAM (+10)');
    }
  } else if (job.countries.includes('Colombia')) {
    score += 10;
    reasons.push('Presencial o híbrida en Colombia (+10)');
  } else {
    score -= 30;
    reasons.push(`Presencial o híbrida en ${job.countries.join(', ') || 'otro país'} (-30)`);
  }

  return { score: Math.max(0, Math.min(100, score)), reasons };
}
