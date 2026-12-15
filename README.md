# LELYA DANCE

Официальный сайт детской танцевальной студии **LELYA DANCE** в Вуппертале.

Сайт: https://lelyadance.github.io/

## Публичные страницы
- Украинская: `/`
- Немецкая: `/de/`
- Русская: `/ru/`
- Спецпроект Zauberland: `/zauberland/`

## Структура проекта

```text
src/
  pages/                 # Astro-маршруты основного сайта
  i18n/                  # Единая конфигурация языков
assets/
  css/style.css          # Общие стили основного сайта
  js/script.js           # Форма и клиентская логика
images/                  # Фото студии, педагогов и маскот
img/                     # Favicon и PWA-иконки
zauberland/              # Самостоятельный статический спецпроект
public/                  # Дополнительные публичные файлы Astro
.github/workflows/       # Сборка и деплой GitHub Pages
```

## Локальная сборка

```bash
npm install
npm run dev
npm run build
npm run preview
```

GitHub Actions собирает Astro, добавляет существующие статические ресурсы и публикует `dist/` в GitHub Pages.

## Инварианты
- Сохранять URL `/`, `/de/`, `/ru/`, `/zauberland/`.
- Не менять Formspree endpoint и имена полей формы.
- Сохранять оригинальные фотографии и маскот.
- Zauberland остаётся самостоятельной страницей со своими CSS/JS.
- До окончания миграции оригинальные HTML-файлы остаются источником контента.
