export const siteMeta = {
  uk: { lang: 'uk', title: "LELYA DANCE — дитяча танцювальна студія у Вупперталі", description: "Дитяча танцювальна студія LELYA DANCE у Вупперталі. Танці та розвиток для дітей від 3 до 10 років.", path: '/' },
  de: { lang: 'de', title: "LELYA DANCE — Kindertanzstudio in Wuppertal", description: "LELYA DANCE — Tanzstudio für Kinder von 3 bis 10 Jahren in Wuppertal.", path: '/de/' },
  ru: { lang: 'ru', title: "LELYA DANCE — детская танцевальная студия в Вуппертале", description: "Детская танцевальная студия LELYA DANCE в Вуппертале. Танцы и развитие для детей от 3 до 10 лет.", path: '/ru/' },
} as const;

export type SiteLanguage = keyof typeof siteMeta;
