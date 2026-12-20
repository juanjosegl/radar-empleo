import { ADVANCED_ENGLISH, anyWord } from '../../../backend/src/lib/score.ts';
import type { Profile, Skill } from './api.ts';

// El CV se lee en el navegador: nunca sale del equipo de quien lo carga.
export async function readCv(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return readPdf(file);
  if (name.endsWith('.docx')) return readDocx(file);
  if (name.endsWith('.txt') || name.endsWith('.md')) return file.text();
  throw new Error('cv.unsupported');
}

async function readPdf(file: File): Promise<string> {
  // Se carga solo cuando alguien sube un PDF: pdf.js pesa más que el resto del panel.
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages.join('\n');
}

async function readDocx(file: File): Promise<string> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const xml = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'word/document.xml' })['word/document.xml'];
  if (!xml) throw new Error('cv.unreadable');
  return docxText(strFromU8(xml));
}

export function docxText(xml: string): string {
  return xml
    .replace(/<\/w:p>|<w:br\/>|<w:tab\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// Tecnologías que el radar sabe reconocer en un CV, con la categoría de Get on Board donde suelen publicarse.
// Las palabras ambiguas (go, c, r) se dejan fuera: darían falsos positivos en cualquier texto en español.
type Known = { name: string; keywords: string[]; category: string };
const PROG = 'programming';
const OPS = 'sysadmin-devops-qa';
const MOBILE = 'mobile-developer';
const ML = 'machine-learning-ai';
const DATA = 'data-science-analytics';
const DESIGN = 'design-ux';
const SEC = 'cybersecurity';

export const KNOWN_SKILLS: Known[] = [
  { name: 'JavaScript', keywords: ['javascript', 'js', 'ecmascript'], category: PROG },
  { name: 'TypeScript', keywords: ['typescript', 'ts'], category: PROG },
  { name: 'React', keywords: ['react', 'reactjs', 'react.js'], category: PROG },
  { name: 'Next.js', keywords: ['nextjs', 'next.js'], category: PROG },
  { name: 'Vue', keywords: ['vue', 'vuejs', 'vue.js', 'nuxt'], category: PROG },
  { name: 'Angular', keywords: ['angular'], category: PROG },
  { name: 'Svelte', keywords: ['svelte', 'sveltekit'], category: PROG },
  { name: 'Node', keywords: ['node', 'nodejs', 'node.js'], category: PROG },
  { name: 'NestJS', keywords: ['nestjs', 'nest.js'], category: PROG },
  { name: 'Express', keywords: ['express', 'expressjs'], category: PROG },
  { name: 'PHP', keywords: ['php'], category: PROG },
  { name: 'Laravel', keywords: ['laravel'], category: PROG },
  { name: 'Python', keywords: ['python'], category: PROG },
  { name: 'Django', keywords: ['django'], category: PROG },
  { name: 'FastAPI', keywords: ['fastapi'], category: PROG },
  { name: 'Java', keywords: ['java'], category: PROG },
  { name: 'Spring', keywords: ['spring', 'spring boot', 'springboot'], category: PROG },
  { name: 'Kotlin', keywords: ['kotlin'], category: MOBILE },
  { name: 'C#', keywords: ['c#', 'csharp'], category: PROG },
  { name: '.NET', keywords: ['.net', 'dotnet', 'asp.net'], category: PROG },
  { name: 'Go', keywords: ['golang'], category: PROG },
  { name: 'Rust', keywords: ['rust'], category: PROG },
  { name: 'Ruby', keywords: ['ruby', 'rails', 'ruby on rails'], category: PROG },
  { name: 'Elixir', keywords: ['elixir', 'phoenix'], category: PROG },
  { name: 'GraphQL', keywords: ['graphql'], category: PROG },
  { name: 'HTML y CSS', keywords: ['html', 'css', 'sass', 'tailwind'], category: PROG },
  { name: 'PostgreSQL', keywords: ['postgres', 'postgresql'], category: PROG },
  { name: 'MySQL', keywords: ['mysql', 'mariadb'], category: PROG },
  { name: 'MongoDB', keywords: ['mongodb', 'mongo'], category: PROG },
  { name: 'Redis', keywords: ['redis'], category: PROG },
  { name: 'SQL', keywords: ['sql', 'sql server'], category: DATA },
  { name: 'AWS', keywords: ['aws', 'amazon web services', 'lambda', 'dynamodb'], category: OPS },
  { name: 'Azure', keywords: ['azure'], category: OPS },
  { name: 'GCP', keywords: ['gcp', 'google cloud'], category: OPS },
  { name: 'Docker', keywords: ['docker', 'contenedores', 'containers'], category: OPS },
  { name: 'Kubernetes', keywords: ['kubernetes', 'k8s'], category: OPS },
  { name: 'Terraform', keywords: ['terraform', 'iac'], category: OPS },
  { name: 'CI/CD', keywords: ['ci/cd', 'github actions', 'gitlab ci', 'jenkins'], category: OPS },
  { name: 'Linux', keywords: ['linux', 'bash'], category: OPS },
  { name: 'QA', keywords: ['qa', 'testing', 'pruebas automatizadas', 'automatización de pruebas', 'automatizacion de pruebas'], category: OPS },
  { name: 'Playwright', keywords: ['playwright'], category: OPS },
  { name: 'Cypress', keywords: ['cypress'], category: OPS },
  { name: 'Selenium', keywords: ['selenium'], category: OPS },
  { name: 'Android', keywords: ['android'], category: MOBILE },
  { name: 'iOS', keywords: ['ios', 'swift', 'swiftui'], category: MOBILE },
  { name: 'Flutter', keywords: ['flutter', 'dart'], category: MOBILE },
  { name: 'React Native', keywords: ['react native', 'react-native'], category: MOBILE },
  { name: 'IA', keywords: ['ia', 'ai', 'inteligencia artificial', 'llm', 'llms', 'openai', 'langchain'], category: ML },
  { name: 'Machine Learning', keywords: ['machine learning', 'aprendizaje automático', 'aprendizaje automatico', 'deep learning', 'tensorflow', 'pytorch', 'scikit-learn'], category: ML },
  { name: 'Datos', keywords: ['pandas', 'power bi', 'powerbi', 'tableau', 'etl', 'spark', 'airflow', 'data engineering'], category: DATA },
  { name: 'Diseño UX/UI', keywords: ['figma', 'ux', 'design system', 'diseño de interfaces'], category: DESIGN },
  { name: 'Ciberseguridad', keywords: ['ciberseguridad', 'cybersecurity', 'pentesting', 'owasp', 'siem'], category: SEC },
  { name: 'n8n', keywords: ['n8n', 'zapier', 'make.com'], category: PROG },
];

// Nombres tal como los publica Get on Board, con las variantes que suelen aparecer en un CV.
const COUNTRIES: Record<string, string[]> = {
  Colombia: ['colombia'],
  Chile: ['chile'],
  Peru: ['peru', 'perú'],
  Mexico: ['mexico', 'méxico'],
  Argentina: ['argentina'],
  Uruguay: ['uruguay'],
  Brasil: ['brasil', 'brazil'],
  Ecuador: ['ecuador'],
  Venezuela: ['venezuela'],
  Bolivia: ['bolivia'],
  Paraguay: ['paraguay'],
  'Costa Rica': ['costa rica'],
  Panama: ['panama', 'panamá'],
  Guatemala: ['guatemala'],
  Spain: ['españa', 'spain'],
  'United States': ['estados unidos', 'united states'],
};

const MAX_SKILLS = 20;
const count = (text: string, keywords: string[]) => text.match(new RegExp(anyWord(keywords).source, 'giu'))?.length ?? 0;

export type CvResult = { profile: Profile; found: string[] };

// Arma un perfil a partir del texto del CV. Lo que el CV no dice (umbral, países si no aparecen) se toma de `base`.
export function profileFromCv(text: string, base: Profile): CvResult {
  const found = KNOWN_SKILLS.map((skill) => ({ skill, hits: count(text, skill.keywords) }))
    .filter((f) => f.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, MAX_SKILLS);

  // Lo que más se repite en el CV es lo que la persona usa a diario: 10 puntos. El resto, 5.
  const skills: Skill[] = found.map(({ skill, hits }) => ({ name: skill.name, keywords: skill.keywords, points: hits >= 3 ? 10 : 5 }));
  const categories = [...new Set(found.map((f) => f.skill.category))];
  const countries = Object.entries(COUNTRIES)
    .map(([name, words]) => ({ name, hits: count(text, words) }))
    .filter((c) => c.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((c) => c.name);

  return {
    found: found.map((f) => f.skill.name),
    profile: {
      ...base,
      skills: skills.length ? skills : base.skills,
      categories: categories.length ? categories : base.categories,
      onsiteCountries: countries.length ? countries : base.onsiteCountries,
      // Si el CV declara inglés B2 o superior, esas ofertas no deben restar.
      penalizeAdvancedEnglish: !ADVANCED_ENGLISH.some((pattern) => pattern.test(text)),
    },
  };
}

// Afinidad con IA: el modelo de embeddings corre en el navegador (onnxruntime con WebAssembly).
// Se carga solo si el visitante lo pide; el navegador lo guarda en caché para las siguientes visitas.
export const EMBEDDING_DOWNLOAD_MB = 118;

export async function embedCv(text: string, onProgress: (percent: number) => void): Promise<string> {
  const [{ pipeline }, { EMBEDDING_MODEL, encodeVector, queryText }] = await Promise.all([
    import('@huggingface/transformers'),
    import('../../../backend/src/lib/embeddings.ts'),
  ]);
  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL, {
    dtype: 'q8',
    progress_callback: (event: { status: string; progress?: number; file?: string }) => {
      if (event.status === 'progress' && event.file?.endsWith('.onnx') && event.progress !== undefined) onProgress(Math.round(event.progress));
    },
  });
  const output = await extractor(queryText(text), { pooling: 'mean', normalize: true });
  return encodeVector(output.data as Float32Array);
}
