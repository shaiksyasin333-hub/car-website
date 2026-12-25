/* ==========================================================================
   VELTRIX — Vanilla JS Scrollytelling Engine
   - Canvas frame sequence preloader, decode(), nearest-loaded fallback
   - Single rAF loop for Hero + Dismantle lerp scrubbing & HUD updates
   - Dynamic frame-locked dismantle callouts
   - Statement word-by-word scroll reveal
   - Hover/tap/keyboard lineup accordion
   - Custom "headlight" cursor (desktop pointer: fine only)
   - Fixed 8fps film grain tile
   - Minimal flat reservation sheet
   ========================================================================== */

(function () {
  'use strict';

  const cfg = window.VELTRIX_CONFIG;
  if (!cfg) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(pointer: fine)').matches;

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
  const padNum = (n, width) => String(n).padStart(width, '0');

  /* ------------------------------------------------------------------------
     Utility: Build zero-padded frame URL (1-indexed)
     ------------------------------------------------------------------------ */
  function frameUrl(seqCfg, index0, isMobile) {
    const base = isMobile ? seqCfg.mobilePath : seqCfg.desktopPath;
    return `${base}${padNum(index0 + 1, seqCfg.pad)}${seqCfg.ext}`;
  }

  /* ------------------------------------------------------------------------
     Utility: Normalized scroll progress through a tall sticky wrapper (0..1)
     ------------------------------------------------------------------------ */
  function computeWrapperProgress(wrapper) {
    if (!wrapper) return 0;
    const rect = wrapper.getBoundingClientRect();
    const scrollable = Math.max(1, wrapper.offsetHeight - window.innerHeight);
    return clamp(-rect.top / scrollable, 0, 1);
  }

  /* Apply configurable section heights to CSS custom properties */
  document.documentElement.style.setProperty('--hero-height', `${cfg.sequences.hero.scrollHeightVh}vh`);
  document.documentElement.style.setProperty('--dismantle-height', `${cfg.sequences.dismantle.scrollHeightVh}vh`);

  /* ------------------------------------------------------------------------
     1. Fixed Film Grain Tile (~8 random shifts per second, 3.5% opacity)
     ------------------------------------------------------------------------ */
  function initGrain() {
    const grainEl = document.getElementById('grain');
    if (!grainEl || prefersReducedMotion) {
      if (grainEl) grainEl.style.display = 'none';
      return;
    }

    const size = cfg.grain.tileSize || 160;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const ctx = tile.getContext('2d');
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 256);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    grainEl.style.opacity = String(cfg.grain.opacity);
    grainEl.style.backgroundImage = `url(${tile.toDataURL('image/png')})`;

    const intervalMs = Math.round(1000 / (cfg.grain.fps || 8));
    window.setInterval(() => {
      const ox = Math.floor(Math.random() * 80) - 40;
      const oy = Math.floor(Math.random() * 80) - 40;
      grainEl.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    }, intervalMs);
  }

  /* ------------------------------------------------------------------------
     2. Custom Cursor ("The Headlight")
     ------------------------------------------------------------------------ */
  function initCursor() {
    if (!isFinePointer || prefersReducedMotion) return;

    const cursorEl = document.getElementById('cursor');
    const labelEl = document.getElementById('cursor-label');
    if (!cursorEl || !labelEl) return;

    document.body.classList.add('has-custom-cursor');

    let mx = -100;
    let my = -100;
    let cx = -100;
    let cy = -100;
    let visible = false;
    let flashTimer = null;

    function updateHoverState(target) {
      const el = target && target.closest ? target.closest('[data-cursor], a, button, [role="button"]') : null;
      if (!el) {
        cursorEl.classList.remove('is-bar');
        labelEl.textContent = '';
        return;
      }

      const slide = el.closest('.lineup-slide');
      let label = el.getAttribute('data-cursor') || '';
      if (slide && el.classList.contains('slide-trigger')) {
        label = slide.classList.contains('is-open') ? 'CONFIGURE' : 'OPEN';
      }
      if (!label) label = el.tagName === 'A' ? 'VIEW' : 'SELECT';

      cursorEl.classList.add('is-bar');
      labelEl.textContent = label;
    }

    document.addEventListener('pointermove', (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (!visible) {
        visible = true;
        cx = mx;
        cy = my;
        cursorEl.classList.add('is-active');
      }
      updateHoverState(e.target);
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      visible = false;
      cursorEl.classList.remove('is-active');
    });

    document.addEventListener('mousedown', () => {
      cursorEl.classList.add('is-flash');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        cursorEl.classList.remove('is-flash');
      }, cfg.cursor.flashDurationMs || 120);
    });

    window.__veltrixRefreshCursor = (x, y) => {
      updateHoverState(document.elementFromPoint(x, y));
    };

    const lerpAmt = cfg.cursor.lerp || 0.18;
    function tick() {
      cx += (mx - cx) * lerpAmt;
      cy += (my - cy) * lerpAmt;
      cursorEl.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     3. Navigation Hide on Scroll Down / Show on Scroll Up
     ------------------------------------------------------------------------ */
  function initNav() {
    const nav = document.getElementById('nav');
    if (!nav) return;

    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (y < 80) {
        nav.classList.remove('is-hidden');
      } else if (y > lastY + 6) {
        nav.classList.add('is-hidden');
      } else if (y < lastY - 6) {
        nav.classList.remove('is-hidden');
      }
      lastY = y;
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     4. Scroll Reveal Observer (non-pinned headlines + lineup entrance)
     ------------------------------------------------------------------------ */
  function initObservers() {
    const revealEls = document.querySelectorAll('[data-observe-reveal]');
    const lineup = document.getElementById('lineup');

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('is-revealed'));
      if (lineup) lineup.classList.add('is-in-view');
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.25 });

    revealEls.forEach((el) => observer.observe(el));

    if (lineup) {
      const lineupObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            lineup.classList.add('is-in-view');
            lineupObserver.unobserve(lineup);
          }
        });
      }, { threshold: 0.15 });
      lineupObserver.observe(lineup);
    }
  }

  /* ------------------------------------------------------------------------
     5. Word-by-word Statement Scroll Reveal (Section 2)
     ------------------------------------------------------------------------ */
  function initStatementReveal() {
    const el = document.querySelector('[data-word-reveal]');
    if (!el || prefersReducedMotion) return null;

    const words = el.textContent.trim().replace(/\s+/g, ' ').split(' ');
    el.innerHTML = words.map((w) => `<span class="word">${w}</span>`).join(' ');
    const wordNodes = Array.from(el.querySelectorAll('.word'));
    const section = el.closest('.statement') || el;

    return () => {
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const progress = clamp((vh * 0.85 - rect.top) / (vh * 0.72), 0, 1);
      const total = wordNodes.length;
      const spread = 1.6 / total;

      for (let i = 0; i < total; i++) {
        const start = (i / total) * (1 - spread);
        const t = clamp((progress - start) / spread, 0, 1);
        wordNodes[i].style.opacity = (0.15 + 0.85 * t).toFixed(3);
      }
    };
  }

  /* ------------------------------------------------------------------------
     6. Frame Sequence Controller (Canvas + Preload + Decode + Fallback)
     ------------------------------------------------------------------------ */
  function createSequence(canvasId, seqCfg, isMobile) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d', { alpha: false });
    const count = seqCfg.frameCount;
    const frames = new Array(count).fill(null);
    const loaded = new Uint8Array(count);

    let lastDrawnIndex = -1;
    let lastRequestedIndex = 0;
    let viewW = 1;
    let viewH = 1;
    let lastDrawRect = { x: 0, y: 0, w: 1, h: 1 };

    function computeDrawRect(imgW, imgH) {
      const isPortrait = viewH > viewW;
      // Cover-fit on landscape, contain-fit vertically centered on portrait
      const scale = isPortrait
        ? Math.min(viewW / imgW, viewH / imgH)
        : Math.max(viewW / imgW, viewH / imgH);
      const w = imgW * scale;
      const h = imgH * scale;
      return { x: (viewW - w) * 0.5, y: (viewH - h) * 0.5, w, h };
    }

    function findNearestLoaded(index) {
      if (loaded[index]) return index;
      for (let offset = 1; offset < count; offset++) {
        const left = index - offset;
        if (left >= 0 && loaded[left]) return left;
        const right = index + offset;
        if (right < count && loaded[right]) return right;
      }
      return -1;
    }

    function drawAt(requestedIndex, force) {
      lastRequestedIndex = clamp(requestedIndex, 0, count - 1);
      const idx = findNearestLoaded(lastRequestedIndex);
      if (idx === -1) return false;
      if (!force && idx === lastDrawnIndex) return false;
      const img = frames[idx];
      if (!img) return false;

      const drawRect = computeDrawRect(img.naturalWidth || 1600, img.naturalHeight || 900);
      lastDrawRect = drawRect;

      ctx.fillStyle = '#07080A';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.drawImage(img, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
      lastDrawnIndex = idx;
      return true;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(1, rect.width);
      viewH = Math.max(1, rect.height);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawAt(lastRequestedIndex, true);
    }

    function loadSingle(index0) {
      return new Promise((resolve) => {
        if (loaded[index0]) {
          resolve(true);
          return;
        }
        const img = new Image();
        img.decoding = 'async';
        img.src = frameUrl(seqCfg, index0, isMobile);

        const markReady = () => {
          frames[index0] = img;
          loaded[index0] = 1;
          // Refresh immediately if this newly decoded frame is exact or closer than fallback
          if (
            lastDrawnIndex === -1 ||
            Math.abs(index0 - lastRequestedIndex) < Math.abs(lastDrawnIndex - lastRequestedIndex)
          ) {
            lastDrawnIndex = -1;
          }
          resolve(true);
        };

        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(markReady).catch(markReady);
          } else {
            markReady();
          }
        };
        img.onerror = () => resolve(false);
      });
    }

    async function loadRange(start0, endExclusive, onProgress) {
      const total = Math.max(1, endExclusive - start0);
      let done = 0;
      let cursor = start0;
      const workers = Math.min(cfg.preload.concurrency || 6, total);

      async function worker() {
        while (cursor < endExclusive) {
          const i = cursor++;
          await loadSingle(i);
          done++;
          if (onProgress) onProgress(done, total);
        }
      }

      const pool = [];
      for (let w = 0; w < workers; w++) pool.push(worker());
      await Promise.all(pool);
    }

    function mapFrameCoord(xPct, yPct) {
      return {
        x: lastDrawRect.x + (xPct / 100) * lastDrawRect.w,
        y: lastDrawRect.y + (yPct / 100) * lastDrawRect.h,
      };
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });

    return {
      canvas,
      current: 0,
      drawAt,
      resize,
      loadRange,
      mapFrameCoord,
    };
  }

  /* ------------------------------------------------------------------------
     7. Dismantle Callouts (SVG hairlines pinned to exact frame coordinates)
     ------------------------------------------------------------------------ */
  function initDismantleCallouts() {
    const svg = document.getElementById('callouts-svg');
    const itemsWrap = document.getElementById('callouts-items');
    if (!svg || !itemsWrap) return null;

    const svgNS = 'http://www.w3.org/2000/svg';
    const entries = cfg.dismantleCallouts.map((c) => {
      const labelEl = document.createElement('div');
      labelEl.className = 'callout-label';
      labelEl.dataset.calloutId = c.id;
      labelEl.innerHTML = `
        <span class="callout-label__key mono">${c.key}</span>
        <p class="callout-label__text">${c.text}</p>
      `;
      itemsWrap.appendChild(labelEl);

      const g = document.createElementNS(svgNS, 'g');
      g.style.opacity = '0';
      g.style.transition = 'opacity 0.45s cubic-bezier(0.16,1,0.3,1)';

      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('stroke', '#EDEAE4');
      line.setAttribute('stroke-opacity', '0.45');
      line.setAttribute('stroke-width', '1');

      const tick = document.createElementNS(svgNS, 'line');
      tick.setAttribute('stroke', '#CFE3FF');
      tick.setAttribute('stroke-width', '1');

      const dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('r', '3');
      dot.setAttribute('fill', '#CFE3FF');

      g.appendChild(line);
      g.appendChild(tick);
      g.appendChild(dot);
      svg.appendChild(g);

      return { cfg: c, labelEl, g, line, tick, dot, visible: false };
    });

    function layout(dismantleSeq) {
      if (!dismantleSeq) return;
      const isPortrait = window.innerHeight > window.innerWidth;
      if (isPortrait) return;

      const stageRect = dismantleSeq.canvas.getBoundingClientRect();
      const sw = stageRect.width || 1;
      const sh = stageRect.height || 1;
      svg.setAttribute('viewBox', `0 0 ${sw} ${sh}`);

      entries.forEach((entry) => {
        const c = entry.cfg;
        const p = dismantleSeq.mapFrameCoord(c.dot.x, c.dot.y);
        const lx = (c.label.x / 100) * sw;
        const ly = (c.label.y / 100) * sh;

        entry.labelEl.style.left = `${lx.toFixed(1)}px`;
        entry.labelEl.style.top = `${ly.toFixed(1)}px`;
        entry.labelEl.style.textAlign = c.align === 'right' ? 'right' : 'left';

        // Anchor hairline cleanly above the label key so it never overlaps text
        const labelIsBelowDot = ly > p.y + 40;
        const anchorX = labelIsBelowDot
          ? clamp(lx + 16, 20, sw - 20)
          : clamp(c.dot.x > c.label.x ? lx + 160 : lx - 14, 20, sw - 20);
        const anchorY = labelIsBelowDot ? ly - 10 : ly + 8;

        entry.dot.setAttribute('cx', p.x.toFixed(1));
        entry.dot.setAttribute('cy', p.y.toFixed(1));

        entry.line.setAttribute('x1', p.x.toFixed(1));
        entry.line.setAttribute('y1', p.y.toFixed(1));
        entry.line.setAttribute('x2', anchorX.toFixed(1));
        entry.line.setAttribute('y2', anchorY.toFixed(1));

        const dir = labelIsBelowDot ? -1 : (c.dot.x > c.label.x ? 1 : -1);
        const tickEnd = labelIsBelowDot
          ? clamp(lx, 20, sw - 20)
          : clamp(anchorX + dir * 24, 20, sw - 20);
        // For labels to the right of their dot, extend tick away from the text (to the left)
        if (!labelIsBelowDot && c.dot.x < c.label.x) {
          entry.line.setAttribute('x2', clamp(anchorX - 24, 20, sw - 20).toFixed(1));
          entry.tick.setAttribute('x1', clamp(anchorX - 24, 20, sw - 20).toFixed(1));
          entry.tick.setAttribute('x2', anchorX.toFixed(1));
        } else {
          entry.tick.setAttribute('x1', anchorX.toFixed(1));
          entry.tick.setAttribute('x2', tickEnd.toFixed(1));
        }
        entry.tick.setAttribute('y1', anchorY.toFixed(1));
        entry.tick.setAttribute('y2', anchorY.toFixed(1));
      });
    }

    function updateVisibility(progress) {
      entries.forEach((entry) => {
        const shouldShow = progress >= entry.cfg.revealStart;
        if (shouldShow !== entry.visible) {
          entry.visible = shouldShow;
          entry.labelEl.classList.toggle('is-visible', shouldShow);
          entry.g.style.opacity = shouldShow ? '1' : '0';
        }
      });
    }

    return { layout, updateVisibility };
  }

  /* ------------------------------------------------------------------------
     8. Reduced-Motion Static Galleries (Hero 0/35/65/100%, Dismantle 0/100%)
     ------------------------------------------------------------------------ */
  function initReducedMotionGalleries(isMobile) {
    const heroBox = document.getElementById('hero-reduced');
    const disBox = document.getElementById('dismantle-reduced');

    if (heroBox) {
      const heroCfg = cfg.sequences.hero;
      heroCfg.reducedMotionStops.forEach((stop, i) => {
        const idx = Math.round(stop * (heroCfg.frameCount - 1));
        const img = document.createElement('img');
        img.src = frameUrl(heroCfg, idx, isMobile);
        img.alt = `VELTRIX GT-E sequence frame ${i + 1}`;
        img.loading = i === 0 ? 'eager' : 'lazy';
        heroBox.appendChild(img);
      });
    }

    if (disBox) {
      const disCfg = cfg.sequences.dismantle;
      disCfg.reducedMotionStops.forEach((stop, i) => {
        const idx = Math.round(stop * (disCfg.frameCount - 1));
        const img = document.createElement('img');
        img.src = frameUrl(disCfg, idx, isMobile);
        img.alt = i === 0 ? 'VELTRIX GT-E fully assembled' : 'VELTRIX GT-E exploded architecture';
        img.loading = 'lazy';
        disBox.appendChild(img);
      });
    }
  }

  /* ------------------------------------------------------------------------
     9. Lineup Hover Accordion (Section 4)
     ------------------------------------------------------------------------ */
  function initLineup(onConfigure) {
    const track = document.getElementById('lineup-track');
    if (!track) return;

    const models = cfg.lineup.models;
    const defaultId = cfg.lineup.defaultModelId || models[0].id;
    let openId = defaultId;
    let hoverTimer = null;
    let lastPointer = { x: -1, y: -1 };
    const selectedFinish = {};

    document.addEventListener('pointermove', (e) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
    }, { passive: true });

    const slideNodes = new Map();
    const triggerNodes = [];

    models.forEach((model, idx) => {
      selectedFinish[model.id] = model.swatches[0].name;

      const article = document.createElement('article');
      article.className = 'lineup-slide';
      article.dataset.modelId = model.id;
      article.style.transitionDelay = `${(idx * 0.08).toFixed(2)}s`;
      if (model.id === defaultId) article.classList.add('is-open');

      const specsHtml = model.specs.map((s) => `
        <div class="slide-spec">
          <span class="slide-spec__label mono">${s.label}</span>
          <span class="slide-spec__value mono">${s.value}</span>
        </div>
      `).join('');

      const swatchesHtml = model.swatches.map((sw, sIdx) => `
        <button
          type="button"
          class="swatch${sIdx === 0 ? ' is-active' : ''}"
          style="background-color: ${sw.hex};"
          data-finish="${sw.name}"
          data-cursor="SELECT"
          aria-label="${model.name} finish: ${sw.name}"
          aria-pressed="${sIdx === 0 ? 'true' : 'false'}"
        ></button>
      `).join('');

      article.innerHTML = `
        <button
          type="button"
          class="slide-trigger"
          aria-expanded="${model.id === defaultId ? 'true' : 'false'}"
          aria-controls="lineup-panel-${model.id}"
          aria-label="VELTRIX ${model.name}"
        ></button>

        <div class="slide-closed" aria-hidden="${model.id === defaultId ? 'true' : 'false'}">
          <img
            class="slide-closed__img"
            src="${model.image}"
            alt=""
            style="object-position: ${model.closedFocus || '82% 62%'};"
            loading="lazy"
            decoding="async"
          />
          <span class="slide-closed__num mono">${model.number}</span>
          <span class="slide-closed__name mono">${model.name}</span>
        </div>

        <div class="slide-floor" aria-hidden="true"></div>

        <div class="slide-open" id="lineup-panel-${model.id}" aria-hidden="${model.id === defaultId ? 'false' : 'true'}">
          <div class="slide-open__head" data-slide-line="1">
            <span class="slide-open__num mono">${model.number}</span>
            <h3 class="slide-open__model">${model.name}</h3>
          </div>

          <div class="slide-open__car-wrap">
            <img
              class="slide-open__car"
              src="${model.image}"
              alt="${model.alt}"
              loading="lazy"
              decoding="async"
            />
          </div>

          <div class="slide-open__meta">
            <p class="slide-open__tagline" data-slide-line="2">${model.tagline}</p>
            <div class="slide-open__row">
              <div class="slide-specs" data-slide-line="3">${specsHtml}</div>
              <div class="slide-controls" data-slide-line="4">
                <div class="swatches" role="group" aria-label="${model.name} exterior finishes">
                  ${swatchesHtml}
                </div>
                <a
                  href="#reserve"
                  class="text-link mono js-configure-link"
                  data-model-id="${model.id}"
                  data-cursor="CONFIGURE"
                >Configure →</a>
              </div>
            </div>
          </div>
        </div>
      `;

      article.addEventListener('transitionend', (e) => {
        if (e.propertyName === 'transform') {
          article.style.transitionDelay = '0s';
        }
      });

      const trigger = article.querySelector('.slide-trigger');
      triggerNodes.push(trigger);
      slideNodes.set(model.id, article);

      // Debounced hover (80ms) prevents flicker while sweeping across slides
      article.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        if (hoverTimer) clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => setOpen(model.id), cfg.lineup.hoverDebounceMs || 80);
      });

      article.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse') return;
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = null;
        }
      });

      trigger.addEventListener('click', () => {
        if (openId !== model.id) {
          setOpen(model.id);
        } else if (onConfigure) {
          onConfigure(model.id, selectedFinish[model.id]);
        }
      });

      trigger.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % models.length;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + models.length) % models.length;
        if (nextIdx !== -1) {
          e.preventDefault();
          setOpen(models[nextIdx].id);
          triggerNodes[nextIdx].focus();
        }
      });

      const swatchBtns = article.querySelectorAll('.swatch');
      swatchBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          swatchBtns.forEach((b) => {
            b.classList.remove('is-active');
            b.setAttribute('aria-pressed', 'false');
          });
          btn.classList.add('is-active');
          btn.setAttribute('aria-pressed', 'true');
          selectedFinish[model.id] = btn.getAttribute('data-finish');
        });
      });

      article.querySelector('.js-configure-link').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (onConfigure) onConfigure(model.id, selectedFinish[model.id]);
      });

      track.appendChild(article);
    });

    function setOpen(modelId) {
      if (openId === modelId) return;
      openId = modelId;
      slideNodes.forEach((node, id) => {
        const isOpen = id === modelId;
        node.style.transitionDelay = '0s';
        node.classList.toggle('is-open', isOpen);
        node.querySelector('.slide-trigger').setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        node.querySelector('.slide-closed').setAttribute('aria-hidden', isOpen ? 'true' : 'false');
        node.querySelector('.slide-open').setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      });
      if (window.__veltrixRefreshCursor && lastPointer.x >= 0) {
        window.__veltrixRefreshCursor(lastPointer.x, lastPointer.y);
      }
    }
  }

  /* ------------------------------------------------------------------------
     10. Minimal Flat Reservation / Configurator Sheet
     ------------------------------------------------------------------------ */
  function initReservationSheet() {
    const sheet = document.getElementById('reserve-sheet');
    const backdrop = document.getElementById('sheet-backdrop');
    const closeBtn = document.getElementById('sheet-close');
    const openBtn = document.getElementById('open-reserve-btn');
    const modelSelect = document.getElementById('reserve-model');
    const swatchesWrap = document.getElementById('sheet-swatches');
    const finishName = document.getElementById('sheet-finish-name');
    const form = document.getElementById('reserve-form');
    const status = document.getElementById('sheet-status');
    const emailInput = document.getElementById('reserve-email');

    if (!sheet || !modelSelect || !form) return () => {};

    cfg.lineup.models.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `VELTRIX ${m.name} — ${m.tagline}`;
      modelSelect.appendChild(opt);
    });

    function renderSwatches(modelId, preferredName) {
      const model = cfg.lineup.models.find((m) => m.id === modelId) || cfg.lineup.models[0];
      swatchesWrap.innerHTML = '';
      const activeName = preferredName && model.swatches.some((s) => s.name === preferredName)
        ? preferredName
        : model.swatches[0].name;

      model.swatches.forEach((sw) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `swatch${sw.name === activeName ? ' is-active' : ''}`;
        b.style.backgroundColor = sw.hex;
        b.setAttribute('aria-label', sw.name);
        b.setAttribute('aria-pressed', sw.name === activeName ? 'true' : 'false');
        b.addEventListener('click', () => {
          swatchesWrap.querySelectorAll('.swatch').forEach((n) => {
            n.classList.remove('is-active');
            n.setAttribute('aria-pressed', 'false');
          });
          b.classList.add('is-active');
          b.setAttribute('aria-pressed', 'true');
          finishName.textContent = sw.name;
        });
        swatchesWrap.appendChild(b);
      });
      finishName.textContent = activeName;
    }

    function openSheet(modelId, finish) {
      modelSelect.value = modelId || cfg.lineup.defaultModelId;
      renderSwatches(modelSelect.value, finish);
      status.textContent = '';
      sheet.hidden = false;
      document.body.style.overflowY = 'hidden';
      emailInput.focus();
    }

    function closeSheet() {
      sheet.hidden = true;
      document.body.style.overflowY = '';
    }

    modelSelect.addEventListener('change', () => renderSwatches(modelSelect.value));
    if (openBtn) openBtn.addEventListener('click', () => openSheet(cfg.lineup.defaultModelId));
    if (backdrop) backdrop.addEventListener('click', closeSheet);
    if (closeBtn) closeBtn.addEventListener('click', closeSheet);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = emailInput.value.trim();
      if (!email || !email.includes('@')) {
        status.textContent = 'ENTER A VALID EMAIL ADDRESS.';
        return;
      }
      const model = cfg.lineup.models.find((m) => m.id === modelSelect.value);
      status.textContent = `REGISTERED — ${model.name} / ${finishName.textContent.toUpperCase()} (DEMO).`;
      form.reset();
      modelSelect.value = model.id;
      renderSwatches(model.id, finishName.textContent);
    });

    return openSheet;
  }

  /* ------------------------------------------------------------------------
     11. Preloader & Master Boot Sequence
     ------------------------------------------------------------------------ */
  function finishPreloader(preloader, bar, pctEl) {
    bar.style.transform = 'scaleX(1)';
    pctEl.textContent = '100';
    preloader.classList.add('is-flash');
    setTimeout(() => {
      preloader.classList.add('is-done');
      document.body.classList.remove('is-loading');
    }, 240);
  }

  async function boot() {
    initGrain();
    initCursor();
    initNav();
    initObservers();

    const openReserveSheet = initReservationSheet();
    initLineup(openReserveSheet);

    const preloader = document.getElementById('preloader');
    const preloaderBar = document.getElementById('preloader-bar');
    const preloaderPct = document.getElementById('preloader-percent');
    const preloaderLabel = document.getElementById('preloader-label');

    const isMobile = window.innerWidth < (cfg.preload.mobileBreakpoint || 768);

    if (prefersReducedMotion) {
      initReducedMotionGalleries(isMobile);
      initDismantleCallouts();
      if (preloader) finishPreloader(preloader, preloaderBar, preloaderPct);
      return;
    }

    const heroSeq = createSequence('hero-canvas', cfg.sequences.hero, isMobile);
    const dismantleSeq = createSequence('dismantle-canvas', cfg.sequences.dismantle, isMobile);
    const heroWrapper = document.getElementById('hero');
    const dismantleWrapper = document.getElementById('dismantle');

    const heroProgressBar = document.getElementById('hero-progress');
    const dismantleProgressBar = document.getElementById('dismantle-progress');
    const hudChapter = document.getElementById('hud-chapter');
    const hudSpeed = document.getElementById('hud-speed');
    const hudDistance = document.getElementById('hud-distance');

    const chapterEls = cfg.heroChapters.map((c) => ({
      cfg: c,
      el: document.querySelector(`[data-chapter="${c.id}"]`),
      visible: !!c.persistAtStart,
    }));

    const updateStatement = initStatementReveal();
    const callouts = initDismantleCallouts();

    let lastHeroProgress = -1;
    let lastDismantleProgress = -1;

    function updateHeroUI(p) {
      if (heroProgressBar) heroProgressBar.style.transform = `scaleX(${p.toFixed(4)})`;

      if (heroSeq) {
        const fadeStart = cfg.sequences.hero.fadeOutStart;
        const opacity = p >= fadeStart ? clamp((1 - p) / (1 - fadeStart), 0, 1) : 1;
        heroSeq.canvas.style.opacity = opacity.toFixed(3);
      }

      if (hudSpeed) hudSpeed.textContent = padNum(Math.round(p * cfg.sequences.hero.maxSpeedKmh), 3);
      if (hudDistance) hudDistance.textContent = (p * cfg.sequences.hero.maxDistanceKm).toFixed(1);

      let activeIndex = '01/04';
      chapterEls.forEach((item) => {
        const c = item.cfg;
        if (p >= c.start - 0.02) activeIndex = c.indexLabel;
        const inWindow =
          (c.persistAtStart && p <= c.end) ||
          (c.persistAtEnd && p >= c.start) ||
          (p >= c.start && p <= c.end);

        if (inWindow !== item.visible) {
          item.visible = inWindow;
          if (item.el) item.el.classList.toggle('is-visible', inWindow);
        }
      });
      if (hudChapter) hudChapter.textContent = activeIndex;
    }

    function masterTick() {
      if (heroSeq) {
        const p = computeWrapperProgress(heroWrapper);
        const target = Math.round(p * (cfg.sequences.hero.frameCount - 1));
        heroSeq.current += (target - heroSeq.current) * (cfg.sequences.hero.lerp || 0.15);
        if (Math.abs(target - heroSeq.current) < 0.05) heroSeq.current = target;
        heroSeq.drawAt(Math.round(heroSeq.current));

        if (Math.abs(p - lastHeroProgress) > 0.0002) {
          lastHeroProgress = p;
          updateHeroUI(p);
        }
      }

      if (updateStatement) updateStatement();

      if (dismantleSeq) {
        const p = computeWrapperProgress(dismantleWrapper);
        const target = Math.round(p * (cfg.sequences.dismantle.frameCount - 1));
        dismantleSeq.current += (target - dismantleSeq.current) * (cfg.sequences.dismantle.lerp || 0.15);
        if (Math.abs(target - dismantleSeq.current) < 0.05) dismantleSeq.current = target;
        const drew = dismantleSeq.drawAt(Math.round(dismantleSeq.current));
        if (drew && callouts) callouts.layout(dismantleSeq);

        if (Math.abs(p - lastDismantleProgress) > 0.0002) {
          lastDismantleProgress = p;
          if (dismantleProgressBar) dismantleProgressBar.style.transform = `scaleX(${p.toFixed(4)})`;
          if (callouts) callouts.updateVisibility(p);
        }
      }

      window.requestAnimationFrame(masterTick);
    }

    window.addEventListener('resize', () => {
      if (callouts && dismantleSeq) callouts.layout(dismantleSeq);
    }, { passive: true });

    // Load hero frames 1..40 first, then reveal page
    const initialCount = Math.min(cfg.preload.initialHeroCount || 40, cfg.sequences.hero.frameCount);
    await heroSeq.loadRange(0, initialCount, (done, total) => {
      const pct = Math.round((done / total) * 100);
      if (preloaderBar) preloaderBar.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
      if (preloaderPct) preloaderPct.textContent = padNum(pct, 3);
      if (done === 1) heroSeq.drawAt(0, true);
    });

    heroSeq.drawAt(0, true);
    updateHeroUI(0);
    if (preloaderLabel) preloaderLabel.textContent = 'READY';
    if (preloader) finishPreloader(preloader, preloaderBar, preloaderPct);

    window.requestAnimationFrame(masterTick);

    // Background load: remainder of hero, then dismantle in order
    (async () => {
      await heroSeq.loadRange(initialCount, cfg.sequences.hero.frameCount);
      await dismantleSeq.loadRange(0, cfg.sequences.dismantle.frameCount);
      if (callouts && dismantleSeq) {
        dismantleSeq.drawAt(Math.round(dismantleSeq.current), true);
        callouts.layout(dismantleSeq);
      }
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
