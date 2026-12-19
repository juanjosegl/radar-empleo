import type { RawJob } from './normalize.ts';

const BASE_URL = 'https://www.getonbrd.com/api/v0';

// Categorías públicas de Get on Board (GET /api/v0/categories), para elegir desde el panel.
export const ALL_CATEGORIES: Record<string, string> = {
  programming: 'Programación',
  'sysadmin-devops-qa': 'SysAdmin, DevOps y QA',
  'mobile-developer': 'Desarrollo móvil',
  'machine-learning-ai': 'Machine Learning e IA',
  'data-science-analytics': 'Ciencia de datos y analítica',
  cybersecurity: 'Ciberseguridad',
  'design-ux': 'Diseño y UX',
  'innovation-agile': 'Innovación y agilidad',
  'technical-support': 'Soporte técnico',
  'hardware-electronics': 'Hardware y electrónica',
  'operations-management': 'Operaciones y gestión',
  'digital-marketing': 'Marketing digital',
  'advertising-media': 'Publicidad y medios',
  'customer-support': 'Atención al cliente',
  'education-coaching': 'Educación y coaching',
  sales: 'Ventas',
  hr: 'Personas y RR. HH.',
  other: 'Otros',
};

// Peticiones en serie: son pocas por ejecución y así quedamos lejos del límite de 20 cada 5 s por IP.
export async function fetchCategoryJobs(category: string, maxPages = 5): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = `${BASE_URL}/categories/${category}/jobs?per_page=100&page=${page}&expand=${encodeURIComponent('["company"]')}`;
    const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'radar-empleo' } });
    if (!res.ok) throw new Error(`Get on Board respondió ${res.status} en ${url}`);
    const body = (await res.json()) as { data: RawJob[]; meta: { total_pages: number } };
    jobs.push(...body.data);
    if (page >= body.meta.total_pages) break;
  }
  return jobs;
}

export async function fetchJobs(categories: string[]): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (const category of categories) jobs.push(...(await fetchCategoryJobs(category)));
  return jobs;
}
