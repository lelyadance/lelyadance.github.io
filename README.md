# LELYA DANCE

Официальный сайт детской танцевальной студии **LELYA DANCE** в Вуппертале.

Сайт опубликован через GitHub Pages: https://lelyadance.github.io/

## Языковые версии
- Украинская — https://lelyadance.github.io/
- Немецкая — https://lelyadance.github.io/de/
- Русская — https://lelyadance.github.io/ru/
- Спецпроект **LELYA IM ZAUBERLAND** — https://lelyadance.github.io/zauberland/

## Текущая структура

```text
/
├── index.html              # Главная страница (UA)
├── de/index.html           # Немецкая версия
├── ru/index.html           # Русская версия
├── assets/
│   ├── css/style.css       # Общие стили трёх языковых версий
│   └── js/script.js        # Общая логика формы и интерфейса
├── images/                 # Фото студии, педагогов и маскот
├── img/                    # Favicon и PWA-иконки
├── zauberland/             # Отдельный промо-сайт спектакля
└── docs/                   # Документация проекта
```

## Технические договорённости
- Проект остаётся статическим HTML/CSS/JS: сборка и сервер не нужны.
- Публичные адреса страниц (`/`, `/de/`, `/ru/`, `/zauberland/`) сохраняются.
- Не перемещать изображения без обновления ссылок во всех языковых версиях.
- Основной сайт использует `assets/css/style.css` и `assets/js/script.js`; у Zauberland свои стили и скрипт.
- Форма отправляет заявки через Formspree. Не удалять endpoint и имена существующих полей.
- Изменения вносить в отдельной ветке и объединять в `main` после проверки.

## Документация
См. [архитектуру и план развития](docs/PROJECT-STRUCTURE.md).
