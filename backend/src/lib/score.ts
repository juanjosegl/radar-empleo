import type { Job } from './normalize.ts';

export type Skill = { name: string; keywords: string[]; points: number };

// Perfil de búsqueda: se edita desde el panel y se guarda en DynamoDB.
export type Profile = {
  skills: Skill[];
  threshold: number; // puntaje mínimo para avisar por Telegram
  categories: string[]; // categorías de Get on Board a consultar
  onsiteCountries: string[]; // países donde aceptas trabajo presencial o híbrido
  penalizeAdvancedEnglish: boolean;
};

// 10 puntos: lo que uso a diario. 5 puntos: lo que conozco o complementa el perfil.
export const DEFAULT_PROFILE: Profile = {
  skills: [
    { name: 'NestJS', keywords: ['nestjs', 'nest.js'], points: 10 },
    { name: 'Laravel', keywords: ['laravel'], points: 10 },
    { name: 'Vue', keywords: ['vue', 'vuejs', 'vue.js'], points: 10 },
    { name: 'React', keywords: ['react', 'reactjs', 'react.js'], points: 10 },
    { name: 'Next.js', keywords: ['nextjs', 'next.js'], points: 10 },
    { name: 'TypeScript', keywords: ['typescript'], points: 10 },
    { name: 'Node', keywords: ['node', 'nodejs', 'node.js'], points: 10 },
    { name: 'PostgreSQL', keywords: ['postgres', 'postgresql'], points: 10 },
    { name: 'QA', keywords: ['qa', 'testing', 'pruebas automatizadas', 'automatización de pruebas', 'automatizacion de pruebas'], points: 5 },
    { name: 'Playwright', keywords: ['playwright'], points: 5 },
    { name: 'n8n', keywords: ['n8n'], points: 5 },
    { name: 'IA', keywords: ['ia', 'ai', 'inteligencia artificial', 'llm', 'llms'], points: 5 },
    { name: 'Python', keywords: ['python'], points: 5 },
    { name: 'Java', keywords: ['java'], points: 5 },
    { name: 'Angular', keywords: ['angular'], points: 5 },
  ],
  threshold: 60,
  categories: ['programming', 'sysadmin-devops-qa', 'mobile-developer', 'machine-learning-ai'],
  onsiteCountries: ['Colombia'],
  penalizeAdvancedEnglish: true,
};

const MAX_STACK_POINTS = 50;

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Límites de palabra con Unicode: \b de JavaScript no entiende tildes ni ñ.
// Las palabras clave vienen del panel: se escapan para que nunca se interpreten como expresión regular.
export const anyWord = (words: string[]) =>
  new RegExp(`(?<![\\p{L}\\d])(?:${words.map(escapeRegex).join('|')})(?![\\p{L}\\d])`, 'iu');

export const ADVANCED_ENGLISH = [
  /ingl[eé]s[^.;]{0,40}?(\b(b2|c1|c2)\b|avanzado|fluido|fluidez|intermedio[\s-]+avanzado|nativo)/iu,
  /(\b(b2|c1|c2)\b|avanzado|fluido)[^.;]{0,15}?ingl[eé]s/iu,
  /english[^.;]{0,40}?(\b(b2|c1|c2)\b|advanced|fluent|fluency|proficien|upper[\s-]intermediate|native)/iu,
  /(advanced|fluent|proficient|upper[\s-]intermediate|native)[^.;]{0,15}?english/iu,
];
const LATAM_WORDS = ['latam', 'latinoamérica', 'latinoamerica', 'américa latina', 'america latina'];

export type Score = { score: number; reasons: string[]; skills: string[] };
export type ScoredJob = Job & Score;

function compile(profile: Profile) {
  return {
    skills: profile.skills.filter((s) => s.keywords.length).map((s) => ({ ...s, pattern: anyWord(s.keywords) })),
    openToRegion: anyWord([...profile.onsiteCountries, ...LATAM_WORDS]),
  };
}
const cache = new WeakMap<Profile, ReturnType<typeof compile>>();

export function scoreJob(job: Job, profile: Profile = DEFAULT_PROFILE): Score {
  let compiled = cache.get(profile);
  if (!compiled) cache.set(profile, (compiled = compile(profile)));

  const reasons: string[] = [];
  let score = 0;

  const matched = compiled.skills.filter((s) => s.pattern.test(job.text));
  const stackPoints = Math.min(MAX_STACK_POINTS, matched.reduce((sum, s) => sum + s.points, 0));
  if (matched.length) {
    score += stackPoints;
    reasons.push(`Stack: ${matched.map((s) => s.name).join(', ')} (${stackPoints >= 0 ? '+' : ''}${stackPoints})`);
  }

  if (/full[\s-]?stack/i.test(job.title) || matched.some((s) => s.points > 0 && s.pattern.test(job.title))) {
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

  if (profile.penalizeAdvancedEnglish && ADVANCED_ENGLISH.some((pattern) => pattern.test(job.text))) {
    score -= 25;
    reasons.push('Pide inglés B2 o superior (-25)');
  }

  const onsiteMatch = job.countries.filter((c) => profile.onsiteCountries.includes(c));
  if (job.modality === 'fully_remote') {
    score += 20;
    reasons.push('100% remota (+20)');
  } else if (job.modality === 'remote_local') {
    score += 10;
    reasons.push('Remota dentro de un país (+10)');
    if (compiled.openToRegion.test(job.text)) {
      score += 10;
      reasons.push('Abierta a tu país o a LATAM (+10)');
    }
  } else if (onsiteMatch.length) {
    score += 10;
    reasons.push(`Presencial o híbrida en ${onsiteMatch.join(', ')} (+10)`);
  } else {
    score -= 30;
    reasons.push(`Presencial o híbrida en ${job.countries.join(', ') || 'otro país'} (-30)`);
  }

  return { score: Math.max(0, Math.min(100, score)), reasons, skills: matched.map((s) => s.name) };
}
