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
  const ROTATE_DELAY = 8000;
  const SWITCH_OUT_MS = 220;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let current = 0;
  let requested = 0;
  let inView = false;
  let autoVisible = false;
  let autoTimer;
  let navigationId = 0;
  let preloadRunning = false;
  const frameCache = new Map();

  // Keep each screenshot mounted so the laptop and placard can change together.
  const posters = items.map((li, index) => {
    if (index === 0) return poster;
    const image = document.createElement('img');
    image.className = 'ws-poster';
    image.src = li.dataset.shot;
    image.alt = li.dataset.alt;
    image.decoding = 'async';
    image.draggable = false;
    image.setAttribute('aria-hidden', 'true');
    screen.appendChild(image);
    return image;
  });

  async function posterReady(index) {
    const image = posters[index];
    if (!image.complete) {
      await new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    }
    if (image.naturalWidth && image.decode) {
      try { await image.decode(); } catch { /* The loaded image can still display. */ }
    }
  }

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
    // Put the iframe's own scrollbar outside the clipped laptop screen.
    f.style.width = `${width + 24}px`;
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
    posters.forEach((image, index) => {
      const active = index === current;
      image.classList.toggle('is-current', active);
      image.setAttribute('aria-hidden', String(!active));
    });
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

  function scheduleAuto() {
    clearTimeout(autoTimer);
    if (!autoVisible || document.hidden || reducedMotion.matches || items.length < 2) return;
    autoTimer = setTimeout(() => go(current + 1), ROTATE_DELAY);
  }

  async function go(i) {
    const target = (i + items.length) % items.length;
    requested = target;
    const requestId = ++navigationId;
    clearTimeout(autoTimer);
    await posterReady(target);
    if (requestId !== navigationId) return;
    if (!reducedMotion.matches) {
      root.classList.add('is-switching');
      await new Promise((resolve) => setTimeout(resolve, SWITCH_OUT_MS));
      if (requestId !== navigationId) return;
    }
    current = target;
    render();
    if (!reducedMotion.matches) {
      requestAnimationFrame(() => {
        if (requestId === navigationId) root.classList.remove('is-switching');
      });
    }
    scheduleAuto();
  }

  // Website controls
  prevBtn.addEventListener('click', () => go(requested - 1));
  nextBtn.addEventListener('click', () => go(requested + 1));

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
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(requested + (dx < 0 ? 1 : -1));
  });
  screen.addEventListener('pointercancel', () => { start = null; });

  // Start preloading near the viewport; retain each iframe for later visits.
  new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    showFrames();
    if (inView) preloadFrames();
  }, { rootMargin: '300px 0px' }).observe(root);

  // Rotate only while the showcase is actually visible.
  new IntersectionObserver((entries) => {
    autoVisible = entries.some((entry) => entry.isIntersecting);
    scheduleAuto();
  }, { threshold: 0.3 }).observe(root);

  document.addEventListener('visibilitychange', scheduleAuto);
  reducedMotion.addEventListener('change', scheduleAuto);

  desktopQuery.addEventListener('change', () => { showFrames(); preloadFrames(); });

  render();
})();
