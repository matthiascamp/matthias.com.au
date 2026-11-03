// Selected work — laptop showcase (concept B2)
(() => {
  const root = document.querySelector('[data-ws]');
  if (!root) return;

  const items = [...root.querySelectorAll('.ws-item')];
  if (!items.length) return;
  const screen = root.querySelector('[data-ws-screen]');
  const poster = root.querySelector('[data-ws-poster]');
  const placard = root.querySelector('[data-ws-placard]');
  const prevBtn = root.querySelector('[data-ws-prev]');
  const nextBtn = root.querySelector('[data-ws-next]');

  // Live sites only load on a desktop with a mouse, in view, and not on data saver.
  const desktopQuery = window.matchMedia('(min-width: 1000px) and (hover: hover) and (pointer: fine)');
  const saveData = navigator.connection && navigator.connection.saveData;
  const EMBED_TIMEOUT = 9000;
  const REVEAL_DELAY = 1200;
  const PRELOAD_GAP = 500;

  let current = 0;
  let inView = false;
  let preloadRunning = false;
  const frameCache = new Map();

  // Scale each site's virtual viewport to the laptop screen.
  const previewWidth = () => Number(items[current].dataset.previewWidth) || 1200;
  const setScale = () => screen.style.setProperty('--ws-scale', screen.clientWidth / previewWidth());
  new ResizeObserver(setScale).observe(screen);
  setScale();

  const canEmbed = () => inView && desktopQuery.matches && !saveData;

  function showFrames() {
    frameCache.forEach(({ element }, index) => {
      const active = canEmbed() && index === current;
      element.classList.toggle('is-active', active);
      element.setAttribute('aria-hidden', String(!active));
      element.tabIndex = active ? 0 : -1;
    });
  }

  function ensureFrame(index) {
    if (frameCache.has(index)) return frameCache.get(index).promise;
    const li = items[index];
    if (li.dataset.embed !== 'true') return Promise.resolve();
    const f = document.createElement('iframe');
    f.className = 'ws-frame';
    const width = Number(li.dataset.previewWidth) || 1200;
    f.style.width = `${width}px`;
    f.style.height = `${width * 0.625}px`;
    f.title = `${li.dataset.name} live preview`;
    f.loading = 'eager';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    const entry = { element: f, promise: null };
    entry.promise = new Promise((resolve) => {
      let settled = false;
      const finish = () => { if (!settled) { settled = true; resolve(); } };
      const timeout = setTimeout(finish, EMBED_TIMEOUT);
      f.addEventListener('load', () => {
        clearTimeout(timeout);
        setTimeout(() => {
          f.classList.add('is-ready');
          showFrames();
        }, REVEAL_DELAY);
        finish();
      }, { once: true });
      f.addEventListener('error', () => { clearTimeout(timeout); finish(); }, { once: true });
    });
    frameCache.set(index, entry);
    f.src = li.dataset.url;
    screen.appendChild(f);
    showFrames();
    return entry.promise;
  }

  function waitForIdle() {
    return new Promise((resolve) => {
      setTimeout(() => {
        if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 1500 });
        else resolve();
      }, PRELOAD_GAP);
    });
  }

  async function preloadFrames() {
    if (preloadRunning || !canEmbed()) return;
    preloadRunning = true;
    try {
      const order = [current, ...items.map((_, index) => index).filter((index) => index !== current)];
      for (const index of order) {
        if (!canEmbed()) break;
        await ensureFrame(index);
        if (!canEmbed()) break;
        await waitForIdle();
      }
    } finally {
      preloadRunning = false;
      if (canEmbed() && items.some((li, index) => li.dataset.embed === 'true' && !frameCache.has(index))) {
        setTimeout(preloadFrames, 0);
      }
    }
  }

  function render() {
    const li = items[current];
    screen.style.setProperty('--screen', li.dataset.screen);
    poster.src = li.dataset.shot;
    poster.alt = li.dataset.alt;
    setScale();

    // Copy the selected site's title and details into the visible placard.
    placard.setAttribute('style', li.getAttribute('style'));
    placard.classList.toggle('ws-placard--cblends', li.dataset.name === 'CBlends');
    placard.classList.toggle('ws-placard--crisp', li.dataset.name === 'Crisp on Creek');
    const title = li.querySelector('.ws-title').cloneNode(true);
    const panel = li.querySelector('.ws-item__panel').cloneNode(true);
    panel.removeAttribute('id');
    panel.removeAttribute('hidden');
    panel.removeAttribute('role');
    panel.removeAttribute('aria-labelledby');
    panel.style.padding = '0';
    const h = document.createElement('h3');
    h.className = 'ws-placard__title';
    h.style.margin = '0';
    h.appendChild(title);
    placard.replaceChildren(h, panel);

    showFrames();
    if (canEmbed()) {
      ensureFrame(current);
      preloadFrames();
    }
  }

  function go(i) {
    current = (i + items.length) % items.length;
    render();
  }

  // Website controls
  prevBtn.addEventListener('click', () => go(current - 1));
  nextBtn.addEventListener('click', () => go(current + 1));

  let start = null;
  screen.addEventListener('pointerdown', (e) => {
    if (desktopQuery.matches) return;
    start = { x: e.clientX, y: e.clientY };
  });
  screen.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(current + (dx < 0 ? 1 : -1));
  });
  screen.addEventListener('pointercancel', () => { start = null; });

  // Start preloading near the viewport; retain each iframe for later visits.
  new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    showFrames();
    if (inView) preloadFrames();
  }, { rootMargin: '300px 0px' }).observe(root);

  desktopQuery.addEventListener('change', () => { showFrames(); preloadFrames(); });

  render();
})();
