# LELYA DANCE

Официальный сайт детской танцевальной студии **LELYA DANCE** в Вуппертале.

Сайт: https://lelyadance.github.io/

## Публичные страницы
- Украинская: /
- Немецкая: /de/
- Русская: /ru/
- Спецпроект Zauberland: /zauberland/

## Структура проекта
```text
src/
  pages/                  # Astro-маршруты: UA / DE / RU
  layouts/                # Общая HTML-оболочка и SEO
  components/             # Общая композиция страниц и HTML-секции
  data/pages/              # Контент по языкам, разбитый на секции
  i18n/                    # Языковые метаданные
assets/
  css/style.css            # Общие стили основного сайта
  js/script.js             # Форма и клиентская логика
images/                    # Фото студии, педагогов и маскот
img/                       # Favicon и PWA-иконки
zauberland/                # Самостоятельный статический микросайт
cloudflare/photo-manager/  # Telegram bot + Worker + D1 migrations
docs/                      # Документация проекта
.github/workflows/         # Проверка сборки и деплой GitHub Pages
```

## Локальная сборка сайта
```bash
npm install
npm run dev
npm run build
npm run preview
```

GitHub Actions собирает Astro, добавляет статические ресурсы и публикует dist/ в GitHub Pages.

## Telegram-фотогалерея

Фотографии загружаются через Telegram-бота и остаются в Telegram. Worker безопасно выдаёт опубликованные фото сайту, D1 хранит категории, подписи и статусы публикации. R2 и отдельное платное файловое хранилище не используются. Если API не настроен или временно недоступен, сайт сохраняет прежнюю статическую галерею.

Инструкция по настройке: docs/PHOTO-MANAGER.md.

## Инварианты
- Сохранять URL /, /de/, /ru/, /zauberland/.
- Не менять Formspree endpoint и имена полей формы.
- Сохранять оригинальные фотографии и маскот.
- Zauberland остаётся самостоятельной страницей со своими CSS/JS.
- Переводы основного сайта хранятся в src/data/pages/, а общая композиция — в Astro-компонентах.
- Не хранить Telegram token и другие секреты в репозитории.

## CI

Pull requests are validated with the same Astro build and static-file checks used before deployment.
