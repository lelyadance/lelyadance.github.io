/* LELYA DANCE — lightweight interactions */
(() => {
  const form = document.getElementById('contact-form');
  const modal = document.getElementById('success-modal');
  const closeBtn = document.getElementById('close-modal');
  const scrollTopBtn = document.getElementById('scrollTopBtn');
  const closeModal = () => { if (modal) modal.style.display = 'none'; };
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
    window.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });
  }

  if (form) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const submit = form.querySelector('[type="submit"]');
      const originalLabel = submit ? submit.textContent : '';
      if (submit) { submit.disabled = true; submit.textContent = '…'; }
      try {
        const response = await fetch('https://formspree.io/f/meorjvod', {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' }
        });
        if (!response.ok) throw new Error('Form submission failed');
        form.reset();
        if (modal) { modal.style.display = 'flex'; if (closeBtn) closeBtn.focus(); }
      } catch (error) {
        const messages = {
          de: 'Die Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.',
          ru: 'Не удалось отправить заявку. Пожалуйста, попробуйте ещё раз позже.',
          uk: 'Не вдалося надіслати заявку. Будь ласка, спробуйте ще раз пізніше.'
        };
        window.alert(messages[document.documentElement.lang] || messages.de);
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = originalLabel; }
      }
    });
  }

  // Reveal sections gently as they enter the viewport.
  const isTouchLayout = window.matchMedia('(max-width: 700px), (hover: none) and (pointer: coarse)').matches;
  if (!isTouchLayout && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const revealItems = document.querySelectorAll('section h2, .studio-block, .teacher-block, .special-block, .gallery-grid img');
    document.documentElement.classList.add('reveal-ready');
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('reveal', 'is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach(item => {
      item.classList.add('reveal');
      observer.observe(item);
    });
  }


  // Telegram-managed gallery: category filters, caption cards and accessible lightbox.
  const gallery = document.querySelector('[data-gallery-container]');
  const galleryApi = document.body.dataset.galleryApi;
  if (gallery && galleryApi) {
    const language = document.documentElement.lang || 'de';
    const copy = {
      de: {
        all: 'Alle', categories: { lesson: 'Unterricht', performance: 'Auftritte', creative: 'Fotoprojekte', team: 'Team', other: 'Weitere Momente' },
        empty: 'In dieser Kategorie gibt es noch keine Fotos.', close: 'Schließen', gallery: 'Fotogalerie',
        photo: 'Foto aus dem Tanzstudio LELYA DANCE'
      },
      ru: {
        all: 'Все', categories: { lesson: 'Занятия', performance: 'Выступления', creative: 'Фотопроекты', team: 'Команда', other: 'Другие моменты' },
        empty: 'В этой категории пока нет фотографий.', close: 'Закрыть', gallery: 'Фотогалерея',
        photo: 'Фото из танцевальной студии LELYA DANCE'
      },
      uk: {
        all: 'Усі', categories: { lesson: 'Заняття', performance: 'Виступи', creative: 'Фотопроєкти', team: 'Команда', other: 'Інші моменти' },
        empty: 'У цій категорії поки немає фотографій.', close: 'Закрити', gallery: 'Фотогалерея',
        photo: 'Фото з танцювальної студії LELYA DANCE'
      }
    };
    const labels = copy[language] || copy.de;
    let galleryEndpoint;
    try { galleryEndpoint = new URL('/api/photos', galleryApi); }
    catch (error) { console.warn('LELYA DANCE gallery API URL is invalid:', error); }

    if (galleryEndpoint) fetch(galleryEndpoint, { headers: { Accept: 'application/json' } })
      .then(response => {
        if (!response.ok) throw new Error('Gallery API unavailable');
        return response.json();
      })
      .then(payload => {
        if (!Array.isArray(payload.photos) || payload.photos.length === 0) return;
        const photos = payload.photos.filter(photo => photo && photo.id && photo.url && photo.category);
        if (!photos.length) return;

        let activeCategory = 'all';
        const controls = document.createElement('div');
        controls.className = 'gallery-filters';
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label', labels.gallery);
        gallery.before(controls);

        const grid = document.createElement('div');
        grid.className = 'gallery-grid gallery-live-grid';
        grid.setAttribute('aria-live', 'polite');
        gallery.replaceWith(grid);

        const lightbox = document.createElement('div');
        lightbox.className = 'gallery-lightbox';
        lightbox.hidden = true;
        lightbox.setAttribute('role', 'dialog');
        lightbox.setAttribute('aria-modal', 'true');
        lightbox.setAttribute('aria-label', labels.gallery);
        lightbox.innerHTML = '<div class="gallery-lightbox-panel"><button class="gallery-lightbox-close" type="button" aria-label="' + labels.close + '">×</button><img class="gallery-lightbox-image" alt=""><p class="gallery-lightbox-caption"></p></div>';
        document.body.appendChild(lightbox);

        const lightboxImage = lightbox.querySelector('.gallery-lightbox-image');
        const lightboxCaption = lightbox.querySelector('.gallery-lightbox-caption');
        const closeLightbox = () => {
          lightbox.hidden = true;
          document.body.classList.remove('gallery-lightbox-open');
        };
        lightbox.querySelector('.gallery-lightbox-close').addEventListener('click', closeLightbox);
        lightbox.addEventListener('click', event => { if (event.target === lightbox) closeLightbox(); });
        document.addEventListener('keydown', event => { if (event.key === 'Escape' && !lightbox.hidden) closeLightbox(); });

        const openLightbox = (photo, imageUrl, caption) => {
          lightboxImage.src = imageUrl;
          lightboxImage.alt = photo.caption || labels.photo;
          lightboxCaption.textContent = caption;
          lightbox.hidden = false;
          document.body.classList.add('gallery-lightbox-open');
          lightbox.querySelector('.gallery-lightbox-close').focus();
        };

        const availableCategories = [...new Set(photos.map(photo => photo.category))]
          .filter(category => labels.categories[category]);
        const render = () => {
          controls.replaceChildren();
          const filters = [{ id: 'all', label: labels.all }, ...availableCategories.map(id => ({ id, label: labels.categories[id] }))];
          filters.forEach(filter => {
            const count = filter.id === 'all' ? photos.length : photos.filter(photo => photo.category === filter.id).length;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'gallery-filter' + (activeCategory === filter.id ? ' is-active' : '');
            button.textContent = filter.label;
            button.setAttribute('aria-pressed', String(activeCategory === filter.id));
            const countNode = document.createElement('span');
            countNode.className = 'gallery-filter-count';
            countNode.textContent = String(count);
            button.appendChild(countNode);
            button.addEventListener('click', () => { activeCategory = filter.id; render(); });
            controls.appendChild(button);
          });

          grid.replaceChildren();
          const visiblePhotos = activeCategory === 'all' ? photos : photos.filter(photo => photo.category === activeCategory);
          if (!visiblePhotos.length) {
            const empty = document.createElement('p');
            empty.className = 'gallery-empty';
            empty.textContent = labels.empty;
            grid.appendChild(empty);
            return;
          }
          visiblePhotos.forEach(photo => {
            const categoryLabel = labels.categories[photo.category] || labels.categories.other;
            const caption = String(photo.caption || '').trim();
            const imageUrl = new URL(photo.url, galleryApi).href;
            const card = document.createElement('article');
            card.className = 'gallery-card';
            const open = document.createElement('button');
            open.type = 'button';
            open.className = 'gallery-card-image';
            open.setAttribute('aria-label', caption || categoryLabel);
            const image = document.createElement('img');
            image.src = imageUrl;
            image.alt = caption || labels.photo;
            image.loading = 'lazy';
            image.decoding = 'async';
            image.dataset.photoId = photo.id;
            open.appendChild(image);
            open.addEventListener('click', () => openLightbox(photo, imageUrl, caption || categoryLabel));
            const details = document.createElement('div');
            details.className = 'gallery-card-details';
            const category = document.createElement('span');
            category.className = 'gallery-card-category';
            category.textContent = categoryLabel;
            details.appendChild(category);
            if (caption) {
              const text = document.createElement('p');
              text.className = 'gallery-card-caption';
              text.textContent = caption;
              details.appendChild(text);
            }
            card.append(open, details);
            grid.appendChild(card);
          });
        };
        render();
      })
      .catch(error => console.warn('LELYA DANCE gallery kept its static fallback:', error));
  }

  const updateScrollButton = () => {
    if (scrollTopBtn) scrollTopBtn.style.display = window.scrollY > 420 ? 'block' : 'none';
  };
  window.addEventListener('scroll', updateScrollButton, { passive: true });
  updateScrollButton();
  if (scrollTopBtn) scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();
