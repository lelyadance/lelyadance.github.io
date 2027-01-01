export const siteMeta = {
  uk: {
    lang: 'uk',
    title: 'LELYA DANCE — дитячі танці у Вупперталі для дітей 3–12 років',
    description: 'Дитяча танцювальна студія LELYA DANCE у Вупперталі: класична, сучасна та естрадна хореографія для дітей від 3 до 12 років. Пробне заняття на Friedrich-Engels-Allee 162a.',
    path: '/'
  },
  de: {
    lang: 'de',
    title: 'Kindertanz in Wuppertal | LELYA DANCE – Tanzstudio für Kinder',
    description: 'Kindertanz in Wuppertal für Kinder von 3 bis 12 Jahren: klassisches Ballett, moderner Tanz und Showtanz. LELYA DANCE auf der Friedrich-Engels-Allee 162a – jetzt Probestunde anfragen.',
    path: '/de/'
  },
  ru: {
    lang: 'ru',
    title: 'Детские танцы в Вуппертале | LELYA DANCE',
    description: 'Студия детских танцев LELYA DANCE в Вуппертале для детей от 3 до 12 лет. Классическая, современная и эстрадная хореография. Пробное занятие на Friedrich-Engels-Allee 162a.',
    path: '/ru/'
  },
} as const;

export type SiteLanguage = keyof typeof siteMeta;
