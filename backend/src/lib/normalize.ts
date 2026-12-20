// Forma de una oferta en la API pública de Get on Board (solo los campos que usamos).
export type RawJob = {
  id: string;
  links: { public_url: string };
  attributes: {
    title: string;
    description?: string;
    functions?: string;
    desirable?: string;
    projects?: string;
    remote_modality: string;
    countries: string[];
    lang: string;
    published_at: number;
    min_salary: number | null;
    max_salary: number | null;
    company?: { data?: { id?: string; attributes?: { name?: string } } };
  };
};

export type Job = {
  id: string;
  source: 'getonbrd';
  title: string;
  company: string;
  url: string;
  modality: string; // fully_remote | remote_local | hybrid | no_remote
  countries: string[];
  lang: string; // es | en | lang_not_specified
  publishedAt: string;
  minSalary: number | null;
  maxSalary: number | null;
  text: string; // texto plano de la oferta, solo para puntuar
};

export function stripHtml(html = ''): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&') // al final, para no decodificar dos veces
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalize(raw: RawJob): Job {
  const a = raw.attributes;
  const company = a.company?.data;
  return {
    id: raw.id,
    source: 'getonbrd',
    title: a.title.trim(),
    company: company?.attributes?.name ?? company?.id ?? 'Sin empresa',
    url: raw.links.public_url,
    modality: a.remote_modality,
    countries: a.countries,
    lang: a.lang,
    publishedAt: new Date(a.published_at * 1000).toISOString(),
    minSalary: a.min_salary,
    maxSalary: a.max_salary,
    text: [a.title, a.description, a.functions, a.desirable, a.projects].map(stripHtml).join(' '),
  };
}

// La misma oferta puede venir en varias categorías.
export function dedupeById(jobs: Job[]): Job[] {
  return [...new Map(jobs.map((job) => [job.id, job])).values()];
}

// Oferta publicada para el panel público: incluye el texto completo y las categorías donde aparece.
export type PublicJob = Job & { categories: string[] };

// Una oferta puede venir en varias categorías: se guarda una vez con todas ellas.
export function mergeByCategory(entries: { category: string; job: Job }[]): PublicJob[] {
  const byId = new Map<string, PublicJob>();
  for (const { category, job } of entries) {
    const seen = byId.get(job.id);
    if (seen) seen.categories.includes(category) || seen.categories.push(category);
    else byId.set(job.id, { ...job, categories: [category] });
  }
  return [...byId.values()];
}
