export const languages = {
  uk: { label: 'Українська', short: 'UA', href: '/', htmlLang: 'uk' },
  de: { label: 'Deutsch', short: 'DE', href: '/de/', htmlLang: 'de' },
  ru: { label: 'Русский', short: 'RU', href: '/ru/', htmlLang: 'ru' },
} as const;

export type Language = keyof typeof languages;
export const languageOrder: Language[] = ['uk', 'de', 'ru'];
