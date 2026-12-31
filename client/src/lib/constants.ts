import type { Language } from './api';

export const CATEGORIES = [
  { id: 'Education', color: '#36e0c2', labelKey: 'cat.Education', descKey: 'catd.Education' },
  { id: 'Health', color: '#ffb454', labelKey: 'cat.Health', descKey: 'catd.Health' },
  { id: 'Farmers', color: '#7cd66b', labelKey: 'cat.Farmers', descKey: 'catd.Farmers' },
  { id: 'Workers', color: '#7c9cff', labelKey: 'cat.Workers', descKey: 'catd.Workers' },
  { id: 'Women', color: '#ff9fc6', labelKey: 'cat.Women', descKey: 'catd.Women' },
  { id: 'Housing', color: '#68c7e8', labelKey: 'cat.Housing', descKey: 'catd.Housing' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const LANGS: { id: Language; label: string; short: string; speech: string }[] = [
  { id: 'en', label: 'English', short: 'EN', speech: 'en-IN' },
  { id: 'hi', label: 'हिंदी', short: 'हिं', speech: 'hi-IN' },
  { id: 'te', label: 'తెలుగు', short: 'తె', speech: 'te-IN' },
];

export function categoryColor(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.color ?? '#36e0c2';
}

export function speechLang(lang: Language): string {
  return LANGS.find((l) => l.id === lang)?.speech ?? 'en-IN';
}

export function langLabel(lang: Language): string {
  return LANGS.find((l) => l.id === lang)?.label ?? 'English';
}
