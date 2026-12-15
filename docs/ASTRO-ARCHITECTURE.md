# Astro architecture

The public site is built with Astro while preserving its existing static URLs.

## Localized pages

- `src/pages/index.astro` — Ukrainian route.
- `src/pages/de/index.astro` — German route.
- `src/pages/ru/index.astro` — Russian route.
- `src/layouts/SiteLayout.astro` — shared document head, SEO metadata, language alternates, CSS and JavaScript.
- `src/components/SitePage.astro` — shared composition of the page sections.
- `src/components/PageChunk.astro` — renders a trusted static HTML section fragment.

## Translated content

Each language has one JSON file in `src/data/pages/`. Its keys are ordered page regions: `backdrop`, `hero`, `about`, `teachers`, `special`, `gallery`, `maps`, `contact`, and `footer`. This keeps translated copy independent while sharing the rendering structure.

## Static assets

Shared CSS and JavaScript live in `assets/`; photographs remain in `images/`; favicon and PWA assets remain in `img/`. The standalone `zauberland/` microsite retains its own implementation and is copied unchanged during deployment.

## Deployment

GitHub Actions runs `npm run build`, copies the static assets and Zauberland into `dist/`, verifies the three language routes and the standalone microsite, then deploys GitHub Pages.
