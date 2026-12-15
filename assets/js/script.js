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


  // Load Telegram-managed gallery photos when the public Worker URL is configured.
  const gallery = document.querySelector('[data-gallery-container]');
  const galleryApi = document.body.dataset.galleryApi;
  if (gallery && galleryApi) {
    const language = document.documentElement.lang || 'de';
    const emptyAlt = {
      de: 'Foto aus dem Tanzstudio LELYA DANCE',
      ru: 'Фото из танцевальной студии LELYA DANCE',
      uk: 'Фото з танцювальної студії LELYA DANCE'
    };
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
        const fragment = document.createDocumentFragment();
        payload.photos.forEach(photo => {
          if (!photo || !photo.id || !photo.url) return;
          const image = document.createElement('img');
          image.src = new URL(photo.url, galleryApi).href;
          image.alt = photo.caption || emptyAlt[language] || emptyAlt.de;
          image.loading = 'lazy';
          image.decoding = 'async';
          image.dataset.photoId = photo.id;
          fragment.appendChild(image);
        });
        if (fragment.childNodes.length) gallery.replaceChildren(fragment);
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
