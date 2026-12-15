/* LELYA DANCE — lightweight interactions */
(() => {
  const form = document.getElementById('contact-form');
  const modal = document.getElementById('success-modal');
  const closeBtn = document.getElementById('close-modal');
  const scrollTopBtn = document.getElementById('scrollTopBtn');
  const langSelect = document.getElementById('lang-select');

  // Language links are rooted at the GitHub Pages site, regardless of current folder.
  if (langSelect) {
    const current = document.documentElement.lang.toLowerCase();
    langSelect.value = current === 'de' ? 'de' : current === 'ru' ? 'ru' : 'ua';
    langSelect.addEventListener('change', () => {
      const destinations = { ua: '/', de: '/de/', ru: '/ru/' };
      window.location.href = destinations[langSelect.value] || '/';
    });
  }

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

  const updateScrollButton = () => {
    if (scrollTopBtn) scrollTopBtn.style.display = window.scrollY > 420 ? 'block' : 'none';
  };
  window.addEventListener('scroll', updateScrollButton, { passive: true });
  updateScrollButton();
  if (scrollTopBtn) scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();
