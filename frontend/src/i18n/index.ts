import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en.ts';
import { es } from './es.ts';

export const LANGUAGES = ['es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const saved = localStorage.getItem('lang');
const initial: Language = saved === 'es' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';

i18n.use(initReactI18next).init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: initial,
  fallbackLng: 'es',
  interpolation: { escapeValue: false }, // React ya escapa todo lo que pinta
});

i18n.on('languageChanged', (lng) => {
  localStorage.setItem('lang', lng);
  document.documentElement.lang = lng;
  document.title = i18n.t('meta.title');
});
document.documentElement.lang = initial;
document.title = i18n.t('meta.title');

// Formatos dependientes del idioma, compartidos por los componentes.
export const locale = (lng: string) => (lng === 'es' ? 'es-CO' : 'en-US');

export function relativeTime(iso: string, lng: string, now = Date.now()) {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale(lng), { numeric: 'auto' });
  return Math.abs(minutes) < 60 ? rtf.format(minutes, 'minute') : rtf.format(Math.round(minutes / 60), 'hour');
}

export default i18n;
