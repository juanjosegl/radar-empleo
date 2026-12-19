import type { Profile } from './api.ts';

// En el formulario las listas se editan como texto separado por comas.
export type ProfileForm = {
  skills: { name: string; keywords: string; points: number }[];
  threshold: number;
  onsiteCountries: string;
  penalizeAdvancedEnglish: boolean;
  categories: string[];
};

const splitList = (text: string) =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const toForm = (p: Profile): ProfileForm => ({
  skills: p.skills.map((s) => ({ name: s.name, keywords: s.keywords.join(', '), points: s.points })),
  threshold: p.threshold,
  onsiteCountries: p.onsiteCountries.join(', '),
  penalizeAdvancedEnglish: p.penalizeAdvancedEnglish,
  categories: p.categories,
});

export const fromForm = (f: ProfileForm): Profile => ({
  skills: f.skills.map((s) => ({ name: s.name.trim(), keywords: splitList(s.keywords), points: Number(s.points) })),
  threshold: Number(f.threshold),
  onsiteCountries: splitList(f.onsiteCountries),
  penalizeAdvancedEnglish: f.penalizeAdvancedEnglish,
  categories: f.categories,
});
