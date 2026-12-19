import { ALL_CATEGORIES } from './getonbrd.ts';
import type { Profile } from './score.ts';

// El perfil llega del panel por PUT /settings: se valida todo y se reconstruye para descartar campos desconocidos.
export function validateProfile(input: unknown): { profile: Profile } | { errors: string[] } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { errors: ['El cuerpo debe ser un objeto JSON'] };
  const p = input as Record<string, any>;
  const errors: string[] = [];
  const isText = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
  const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

  const skills: any[] = Array.isArray(p.skills) ? p.skills : [];
  if (!Array.isArray(p.skills)) errors.push('skills debe ser una lista');
  if (skills.length > 50) errors.push('Máximo 50 habilidades');
  skills.forEach((s, i) => {
    if (!isText(s?.name, 40)) errors.push(`Habilidad ${i + 1}: el nombre debe tener entre 1 y 40 caracteres`);
    if (!Array.isArray(s?.keywords) || s.keywords.length < 1 || s.keywords.length > 10 || !s.keywords.every((k: unknown) => isText(k, 40)))
      errors.push(`Habilidad ${i + 1}: entre 1 y 10 palabras clave de hasta 40 caracteres`);
    if (!isInt(s?.points, -50, 50)) errors.push(`Habilidad ${i + 1}: los puntos deben ser un entero entre -50 y 50`);
  });

  if (!isInt(p.threshold, 0, 100)) errors.push('El umbral debe ser un entero entre 0 y 100');

  const categories: unknown[] = Array.isArray(p.categories) ? p.categories : [];
  if (!categories.length || !categories.every((c) => typeof c === 'string' && c in ALL_CATEGORIES))
    errors.push('Elige al menos una categoría válida de Get on Board');

  const countries: unknown[] = Array.isArray(p.onsiteCountries) ? p.onsiteCountries : [];
  if (!Array.isArray(p.onsiteCountries) || countries.length > 20 || !countries.every((c) => isText(c, 60)))
    errors.push('onsiteCountries debe ser una lista de hasta 20 países');

  if (typeof p.penalizeAdvancedEnglish !== 'boolean') errors.push('penalizeAdvancedEnglish debe ser verdadero o falso');

  if (errors.length) return { errors };
  return {
    profile: {
      skills: skills.map((s) => ({ name: s.name.trim(), keywords: [...new Set<string>(s.keywords.map((k: string) => k.trim().toLowerCase()))], points: s.points })),
      threshold: p.threshold,
      categories: [...new Set(categories as string[])],
      onsiteCountries: (countries as string[]).map((c) => c.trim()),
      penalizeAdvancedEnglish: p.penalizeAdvancedEnglish,
    },
  };
}
