// Centralized i18n Loader (pt-br for Portuguese devices, us-en for all other languages)
let currentLang = 'pt-br';
let i18nData = null;

function detectLocale() {
  try {
    const saved = localStorage.getItem('tesseract_lang');
    if (saved === 'pt-br' || saved === 'us-en') return saved;
  } catch (_) {}
  const langs = (navigator.languages && navigator.languages.length)
    ? navigator.languages
    : [navigator.language || 'en'];
  const primary = String(langs[0] || '').toLowerCase();
  return primary.startsWith('pt') ? 'pt-br' : 'us-en';
}

function tJs(path, fallback) {
  if (!i18nData || !i18nData.js) return fallback;
  const parts = path.split('.');
  let cur = i18nData.js;
  for (let i = 0; i < parts.length; i++) {
    if (cur && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
      cur = cur[parts[i]];
    } else {
      return fallback;
    }
  }
  return cur;
}

function applyTranslations(data) {
  i18nData = data;
  if (data.meta) {
    if (data.meta.html_lang) document.documentElement.lang = data.meta.html_lang;
    if (data.meta.title) document.title = data.meta.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && data.meta.description) metaDesc.setAttribute('content', data.meta.description);
  }
  if (data.dom) {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (Object.prototype.hasOwnProperty.call(data.dom, k)) {
        el.textContent = data.dom[k];
      }
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const k = el.getAttribute('data-i18n-html');
      if (Object.prototype.hasOwnProperty.call(data.dom, k)) {
        el.innerHTML = data.dom[k];
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      if (Object.prototype.hasOwnProperty.call(data.dom, k)) {
        el.setAttribute('placeholder', data.dom[k]);
      }
    });
    document.querySelectorAll('[data-i18n-value]').forEach((el) => {
      const k = el.getAttribute('data-i18n-value');
      if (Object.prototype.hasOwnProperty.call(data.dom, k)) {
        el.setAttribute('data-value', data.dom[k]);
        if (el.classList.contains('selected')) {
          const input = document.getElementById('fType');
          const label = document.getElementById('csLabel');
          if (input) input.value = data.dom[k];
          if (label) label.textContent = data.dom[k];
        }
      }
    });
  }
  if (Array.isArray(data.hud)) {
    for (let i = 0; i < SECTION_NAMES.length && i < data.hud.length; i++) {
      SECTION_NAMES[i].label = data.hud[i];
    }
    document.querySelectorAll('.h-dot').forEach((d, i) => {
      if (SECTION_NAMES[i]) d.setAttribute('title', SECTION_NAMES[i].label);
    });
    updateNavHUD(currentSecIdx);
  }
  if (data.js && Array.isArray(data.js.story_meta)) {
    STORY_META = data.js.story_meta.slice();
    const metaEl = document.getElementById('storyCanvasMeta');
    if (metaEl && STORY_META[activeStoryStep]) metaEl.textContent = STORY_META[activeStoryStep];
  }
  if (data.js && data.js.gen_data) {
    GEN_DATA = data.js.gen_data;
    renderBenchTrack();
    selectGen(activeGenKey || 'v11');
  }
  calcROI();
  if (demoPayload) {
    renderDemoMeta();
    const isDemo = SECTION_NAMES[currentSecIdx] && SECTION_NAMES[currentSecIdx].id === 'demo';
    replayDemo(!isDemo);
  }
}

async function loadLanguage(lang) {
  currentLang = lang;
  const ptBtn = document.getElementById('langPt');
  const enBtn = document.getElementById('langEn');
  if (ptBtn) ptBtn.classList.toggle('active', lang === 'pt-br');
  if (enBtn) enBtn.classList.toggle('active', lang === 'us-en');
  try {
    const res = await fetch(`locales/${lang}.json`);
    if (!res.ok) throw new Error(`Locale ${lang} unavailable`);
    const data = await res.json();
    applyTranslations(data);
  } catch (_) {}
}

function setLanguage(lang) {
  try { localStorage.setItem('tesseract_lang', lang); } catch (_) {}
  loadLanguage(lang);
}

// 4D Interactive Tesseract (Clean Precision Engineering & Telemetry)
(function initHeroTesseract() {
  const cv = document.getElementById('tesseractHeroCanvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  let angXW = 0.52, angYW = 0.28, angZW = 0.18, angXY = 0.12;
  let velX = 0, velY = 0;
  let dragging = false, lastX = 0, lastY = 0;
  let mouseX = -999, mouseY = -999;
  let tPhase = 0;

  const rawVerts = Array.from({ length: 16 }, (_, i) => [
    (i & 1) ? 1 : -1,
    (i & 2) ? 1 : -1,
    (i & 4) ? 1 : -1,
    (i & 8) ? 1 : -1
  ]);
  const pts = Array.from({ length: 16 }, (_, i) => ({
    idx: i,
    raw: rawVerts[i],
    x: 0,
    y: 0,
    depth: 0,
    wVal: 0,
    outer: (i & 8) !== 0
  }));
  const sortedPts = pts.slice();

  const edges = [];
  for (let i = 0; i < 16; i++) {
    for (let bit = 0; bit < 4; bit++) {
      const j = i ^ (1 << bit);
      if (j > i) {
        edges.push({
          i, j, bit, depth: 0,
          dir: Math.random() < 0.5 ? 1 : -1,
          spd: 0.42 + Math.random() * 0.55,
          off: Math.random()
        });
      }
    }
  }

  const cubeFaces = [
    [0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4],
    [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]
  ];
  const sortedFaces = [
    ...cubeFaces.map(f => ({ f, outer: false, depth: 0 })),
    ...cubeFaces.map(f => ({ f: f.map(v => v | 8), outer: true, depth: 0 }))
  ];

  let bgG = null;
  let lastTs = 0;

  function updatePointerPos(clientX, clientY) {
    const rect = cv.getBoundingClientRect();
    mouseX = (clientX - rect.left) * (cv.width / rect.width);
    mouseY = (clientY - rect.top) * (cv.height / rect.height);
  }

  function dragMove(clientX, clientY) {
    updatePointerPos(clientX, clientY);
    if (!dragging) return;
    const dx = clientX - lastX;
    const dy = clientY - lastY;
    velX = dx * 0.008;
    velY = dy * 0.008;
    angXW += velX;
    angYW += velY;
    lastX = clientX;
    lastY = clientY;
  }

  cv.addEventListener('mousedown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    velX = 0;
    velY = 0;
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  cv.addEventListener('mouseleave', () => { mouseX = -999; mouseY = -999; });
  window.addEventListener('mousemove', (e) => {
    if (!dragging && typeof currentSecIdx !== 'undefined' && currentSecIdx !== 0) return;
    dragMove(e.clientX, e.clientY);
  });

  cv.addEventListener('touchstart', (e) => {
    if (!e.touches || !e.touches.length) return;
    e.preventDefault();
    const t = e.touches[0];
    dragging = true;
    lastX = t.clientX;
    lastY = t.clientY;
    velX = 0;
    velY = 0;
    updatePointerPos(t.clientX, t.clientY);
  }, { passive: false });

  cv.addEventListener('touchmove', (e) => {
    if (!dragging || !e.touches || !e.touches.length) return;
    e.preventDefault();
    const t = e.touches[0];
    dragMove(t.clientX, t.clientY);
  }, { passive: false });

  cv.addEventListener('touchend', () => { dragging = false; mouseX = -999; mouseY = -999; });
  cv.addEventListener('touchcancel', () => { dragging = false; mouseX = -999; mouseY = -999; });

  function frame(ts) {
    requestAnimationFrame(frame);
    // Pausa o render quando a aba Hero nao esta visivel ou em background
    if (document.hidden || (typeof currentSecIdx !== 'undefined' && currentSecIdx !== 0)) {
      lastTs = ts;
      return;
    }

    const dt = lastTs ? Math.min(3.0, (ts - lastTs) / 16.667) : 1.0;
    lastTs = ts;

    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    tPhase += 0.018 * dt;

    if (!dragging) {
      angXW += (0.0055 + velX) * dt;
      angZW += 0.0035 * dt;
      angYW += velY * dt;
      const damp = Math.pow(0.92, dt);
      velX *= damp;
      velY *= damp;
    }

    // 1. Cached radial depth backdrop + precision pedestal
    if (!bgG) {
      bgG = ctx.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, 190);
      bgG.addColorStop(0, 'rgba(229, 169, 60, 0.06)');
      bgG.addColorStop(1, 'rgba(11, 12, 14, 0)');
    }
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.5 + 118, 128, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.12)';
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 140, H * 0.5 + 118); ctx.lineTo(W * 0.5 + 140, H * 0.5 + 118);
    ctx.moveTo(W * 0.5, H * 0.5 + 98); ctx.lineTo(W * 0.5, H * 0.5 + 138);
    ctx.stroke();

    // 2. Zero-allocation 4D -> 3D -> 2D projection
    const cxw = Math.cos(angXW), sxw = Math.sin(angXW);
    const cyw = Math.cos(angYW), syw = Math.sin(angYW);
    const cxy = Math.cos(angXY), sxy = Math.sin(angXY);
    const czw = Math.cos(angZW), szw = Math.sin(angZW);
    const hw = W * 0.5, hh = H * 0.5;

    for (let i = 0; i < 16; i++) {
      const r = rawVerts[i];
      let x = r[0], y = r[1], z = r[2], w = r[3];
      let t = x * cxw - w * sxw; w = x * sxw + w * cxw; x = t;
      t = y * cyw - w * syw; w = y * syw + w * cyw; y = t;
      t = x * cxy - y * sxy; y = x * sxy + y * cxy; x = t;
      t = z * czw - w * szw; w = z * szw + w * czw; z = t;

      const wDist = 3.1 - w;
      const x3 = x / wDist, y3 = y / wDist, z3 = z / wDist;
      const scale = 345 / (2.55 - z3);
      const p = pts[i];
      p.x = hw + x3 * scale;
      p.y = hh + y3 * scale;
      p.depth = z3 + w * 0.45;
      p.wVal = w;
    }

    // Hover detection
    let hoverIdx = -1, bestD = 22;
    if (mouseX >= 0) {
      for (let i = 0; i < 16; i++) {
        const p = pts[i];
        const d = Math.hypot(p.x - mouseX, p.y - mouseY);
        if (d < bestD) { bestD = d; hoverIdx = i; }
      }
    }

    // 3. Architectural glass planes (pre-allocated sort)
    for (let i = 0; i < sortedFaces.length; i++) {
      const sf = sortedFaces[i];
      const f = sf.f;
      sf.depth = (pts[f[0]].depth + pts[f[1]].depth + pts[f[2]].depth + pts[f[3]].depth) * 0.25;
    }
    sortedFaces.sort((a, b) => a.depth - b.depth);

    for (let i = 0; i < sortedFaces.length; i++) {
      const { f, outer, depth } = sortedFaces[i];
      const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]], d = pts[f[3]];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.closePath();
      const alpha = Math.max(0.015, Math.min(0.045, 0.025 + depth * 0.012));
      ctx.fillStyle = outer ? `rgba(229, 169, 60, ${alpha})` : `rgba(244, 244, 245, ${alpha * 0.65})`;
      ctx.fill();
    }

    // 4. Depth-sorted edges + randomized pulses across all 32 edges (zero per-frame gradient allocs)
    for (let i = 0; i < 32; i++) {
      const e = edges[i];
      e.depth = (pts[e.i].depth + pts[e.j].depth) * 0.5;
    }
    edges.sort((a, b) => a.depth - b.depth);

    for (let idx = 0; idx < 32; idx++) {
      const e = edges[idx];
      const a = pts[e.i], b = pts[e.j];
      const isHovEdge = (hoverIdx === e.i || hoverIdx === e.j);
      const normD = Math.max(0, Math.min(1, (e.depth + 1.6) / 3.2));
      const alpha = isHovEdge ? 0.95 : (0.18 + normD * 0.72);
      ctx.lineWidth = isHovEdge ? 1.9 : (0.75 + normD * 1.15);

      if (isHovEdge) {
        ctx.strokeStyle = `rgba(229, 169, 60, ${alpha})`;
      } else if (e.bit === 3) {
        ctx.strokeStyle = `rgba(236, 206, 152, ${alpha * 0.82})`;
      } else if (a.outer && b.outer) {
        ctx.strokeStyle = `rgba(244, 244, 245, ${alpha * 0.88})`;
      } else {
        ctx.strokeStyle = `rgba(229, 169, 60, ${alpha * 0.55})`;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const rawT = (tPhase * e.spd + e.off) % 1.0;
      const pT = e.dir > 0 ? rawT : (1.0 - rawT);
      const px = a.x + (b.x - a.x) * pT;
      const py = a.y + (b.y - a.y) * pT;
      ctx.fillStyle = isHovEdge
        ? 'rgba(229, 169, 60, 0.95)'
        : `rgba(244, 244, 245, ${0.35 + normD * 0.55})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crisp geometric nodes
    sortedPts.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < 16; i++) {
      const p = sortedPts[i];
      const isHov = p.idx === hoverIdx;
      const normD = Math.max(0, Math.min(1, (p.depth + 1.6) / 3.2));
      const r = isHov ? 5.5 : (2.4 + normD * 1.8);

      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 2.0, 0, Math.PI * 2);
      ctx.strokeStyle = isHov ? '#e5a93c' : (p.outer ? 'rgba(244, 244, 245, 0.35)' : 'rgba(229, 169, 60, 0.3)');
      ctx.lineWidth = isHov ? 1.5 : 1.0;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = isHov ? '#e5a93c' : (p.outer ? '#f4f4f5' : '#e5a93c');
      ctx.fill();
    }

    // 6. Subtle rotation angle readout + sleek hover callout with leader line
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(156, 163, 175, 0.58)';
    const xw = ((angXW % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const yw = ((angYW % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    ctx.fillText(`XW ${xw.toFixed(2)}  YW ${yw.toFixed(2)}`, 12, 18);

    if (hoverIdx >= 0) {
      const hp = pts[hoverIdx];
      const tag = `V${String(hp.idx).padStart(2, '0')}  [${hp.raw.join(',')}]  W=${hp.wVal >= 0 ? '+' : ''}${hp.wVal.toFixed(2)}`;
      const tw = ctx.measureText(tag).width;
      const goRight = hp.x < W - tw - 48;
      const lx = goRight ? hp.x + 16 : hp.x - 16;
      const ly = Math.max(30, hp.y - 16);
      const bx = goRight ? lx + 8 : lx - tw - 18;

      ctx.strokeStyle = 'rgba(229, 169, 60, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y);
      ctx.lineTo(lx, ly);
      ctx.lineTo(goRight ? bx : bx + tw + 12, ly);
      ctx.stroke();

      ctx.fillStyle = 'rgba(17, 19, 23, 0.94)';
      ctx.fillRect(bx, ly - 9, tw + 12, 18);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeRect(bx, ly - 9, tw + 12, 18);
      ctx.fillStyle = '#e5a93c';
      ctx.fillRect(bx, ly - 9, 2, 18);
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(tag, bx + 6, ly + 3);
    }
  }

  requestAnimationFrame(frame);
})();

// Animated Brand Logo 4D Tesseract (48x48 high-DPI zero-alloc loop)
(function initBrandTesseract() {
  const cv = document.getElementById('brandTesseract');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const rawVerts = Array.from({ length: 16 }, (_, i) => [
    (i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1
  ]);
  const pts = Array.from({ length: 16 }, (_, i) => ({ x: 0, y: 0, outer: (i & 8) !== 0 }));
  const edges = [];
  for (let i = 0; i < 16; i++) {
    for (let bit = 0; bit < 4; bit++) {
      const j = i ^ (1 << bit);
      if (j > i) edges.push({ i, j, bit });
    }
  }
  let axw = 0.52, azw = 0.18, lastTs = 0;

  function tick(ts) {
    requestAnimationFrame(tick);
    if (document.hidden) { lastTs = ts; return; }
    const dt = lastTs ? Math.min(3.0, (ts - lastTs) / 16.667) : 1.0;
    lastTs = ts;
    axw += 0.008 * dt;
    azw += 0.005 * dt;

    const cxw = Math.cos(axw), sxw = Math.sin(axw);
    const czw = Math.cos(azw), szw = Math.sin(azw);
    for (let i = 0; i < 16; i++) {
      const r = rawVerts[i];
      let x = r[0], y = r[1], z = r[2], w = r[3];
      let t = x * cxw - w * sxw; w = x * sxw + w * cxw; x = t;
      t = z * czw - w * szw; w = z * szw + w * czw; z = t;
      const wd = 3.0 - w;
      const sc = 80 / (2.5 - z / wd);
      pts[i].x = 36 + (x / wd) * sc;
      pts[i].y = 36 + (y / wd) * sc;
    }

    ctx.clearRect(0, 0, 72, 72);
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.6;
    for (let k = 0; k < 32; k++) {
      const e = edges[k];
      const a = pts[e.i], b = pts[e.j];
      ctx.strokeStyle = (e.bit === 3 || (!a.outer && !b.outer))
        ? 'rgba(229, 169, 60, 0.92)'
        : 'rgba(244, 244, 245, 0.9)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  requestAnimationFrame(tick);
})();

// Animated Story Tesseract (420x420 — reactive to active story sub-tab, active only when #historia is visible)
let activeStoryStep = 0;
(function initStoryTesseract() {
  const cv = document.getElementById('storyTesseract');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const rawVerts = Array.from({ length: 16 }, (_, i) => [
    (i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1
  ]);
  const pts = Array.from({ length: 16 }, (_, i) => ({ x: 0, y: 0, depth: 0, outer: (i & 8) !== 0 }));
  const edges = [];
  for (let i = 0; i < 16; i++) {
    for (let bit = 0; bit < 4; bit++) {
      const j = i ^ (1 << bit);
      if (j > i) {
        edges.push({
          i, j, bit, depth: 0,
          phase: Math.random(),
          dir: Math.random() < 0.5 ? 1 : -1,
          spd: 0.25 + Math.random() * 0.45
        });
      }
    }
  }
  let axw = 0.25, ayw = 0.45, azw = 0.15, lastTs = 0;

  function tick(ts) {
    requestAnimationFrame(tick);
    if (document.hidden || (typeof currentSecIdx !== 'undefined' && currentSecIdx !== 1)) {
      lastTs = ts;
      return;
    }
    const dt = lastTs ? Math.min(3.0, (ts - lastTs) / 16.667) : 1.0;
    lastTs = ts;
    const speedMul = activeStoryStep === 1 ? 1.45 : (activeStoryStep === 4 ? 1.15 : 1.0);
    axw += 0.0045 * speedMul * dt;
    ayw += 0.0028 * speedMul * dt;
    azw += 0.0032 * speedMul * dt;

    const cxw = Math.cos(axw), sxw = Math.sin(axw);
    const cyw = Math.cos(ayw), syw = Math.sin(ayw);
    const czw = Math.cos(azw), szw = Math.sin(azw);
    const W = cv.width, H = cv.height, hw = W * 0.5, hh = H * 0.5;

    for (let i = 0; i < 16; i++) {
      const r = rawVerts[i];
      let x = r[0], y = r[1], z = r[2], w = r[3];
      let t = x * cxw - w * sxw; w = x * sxw + w * cxw; x = t;
      t = y * cyw - w * syw; w = y * syw + w * cyw; y = t;
      t = z * czw - w * szw; w = z * szw + w * czw; z = t;
      const wd = 3.05 - w;
      const sc = 880 / (2.38 - z / wd);
      pts[i].x = hw + (x / wd) * sc;
      pts[i].y = hh + (y / wd) * sc;
      pts[i].depth = z / wd + w * 0.45;
    }

    for (let k = 0; k < 32; k++) {
      const e = edges[k];
      e.depth = (pts[e.i].depth + pts[e.j].depth) * 0.5;
    }
    edges.sort((a, b) => a.depth - b.depth);

    ctx.clearRect(0, 0, W, H);

    // Subtle ambient radial glow
    const grad = ctx.createRadialGradient(hw, hh, 30, hw, hh, 420);
    if (activeStoryStep === 1) {
      grad.addColorStop(0, 'rgba(248, 113, 113, 0.14)');
    } else if (activeStoryStep === 5) {
      grad.addColorStop(0, 'rgba(52, 211, 153, 0.13)');
    } else {
      grad.addColorStop(0, 'rgba(229, 169, 60, 0.14)');
    }
    grad.addColorStop(1, 'rgba(11, 12, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Delicate orbital perimeter (stronger on Black-Box Security step 5)
    ctx.beginPath();
    ctx.arc(hw, hh, 310, 0, Math.PI * 2);
    ctx.strokeStyle = activeStoryStep === 5 ? 'rgba(52, 211, 153, 0.28)' : 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = activeStoryStep === 5 ? 1.3 : 1;
    if (activeStoryStep === 5) ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    const stepSec = dt * 0.01667;
    for (let k = 0; k < 32; k++) {
      const e = edges[k];
      const a = pts[e.i], b = pts[e.j];
      const normD = Math.max(0, Math.min(1, (e.depth + 1.6) / 3.2));
      const alpha = 0.22 + normD * 0.72;
      const isInner = e.bit === 3 || (!a.outer && !b.outer);

      ctx.lineWidth = 0.85 + normD * 1.25;
      if (activeStoryStep === 1 && isInner) {
        ctx.strokeStyle = `rgba(248, 113, 113, ${alpha * 0.9})`;
      } else if (activeStoryStep === 5 && !isInner) {
        ctx.strokeStyle = `rgba(52, 211, 153, ${alpha * 0.75})`;
      } else {
        ctx.strokeStyle = isInner
          ? `rgba(229, 169, 60, ${alpha * 0.92})`
          : `rgba(244, 244, 245, ${alpha * 0.85})`;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Randomized signal pulse along every edge
      e.phase = (e.phase + e.dir * e.spd * stepSec + 1) % 1;
      const px = a.x + (b.x - a.x) * e.phase;
      const py = a.y + (b.y - a.y) * e.phase;
      ctx.beginPath();
      ctx.arc(px, py, 1.3 + normD * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = activeStoryStep === 1 ? 'rgba(252, 165, 165, 0.85)' : 'rgba(255, 255, 255, 0.82)';
      ctx.fill();
    }

    for (let i = 0; i < 16; i++) {
      const p = pts[i];
      const normD = Math.max(0, Math.min(1, (p.depth + 1.6) / 3.2));
      const rad = 2.0 + normD * 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad + 3.5, 0, Math.PI * 2);
      ctx.strokeStyle = p.outer ? 'rgba(244, 244, 245, 0.16)' : 'rgba(229, 169, 60, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = p.outer ? '#f4f4f5' : '#e5a93c';
      ctx.fill();
    }
  }
  requestAnimationFrame(tick);
})();

// Animated 4D Tesseract Favicon (lightweight vector SVG — zero PNG encoding overhead)
(function initAnimatedFavicon() {
  const link = document.getElementById('dynFavicon');
  if (!link) return;
  let axw = 0.4, azw = 0.2;

  function r4(v, a, b, th) {
    const c = Math.cos(th), s = Math.sin(th);
    const out = v.slice();
    out[a] = v[a] * c - v[b] * s;
    out[b] = v[a] * s + v[b] * c;
    return out;
  }

  function tick() {
    axw += 0.045;
    azw += 0.028;

    const pts = [];
    for (let i = 0; i < 16; i++) {
      let v = [(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1];
      v = r4(v, 0, 3, axw);
      v = r4(v, 2, 3, azw);
      const wd = 3.0 - v[3];
      const x3 = v[0] / wd, y3 = v[1] / wd, z3 = v[2] / wd;
      const sc = 46 / (2.5 - z3);
      pts.push({ x: (16 + x3 * sc).toFixed(1), y: (16 + y3 * sc).toFixed(1), outer: (i & 8) !== 0 });
    }

    let lines = '';
    for (let i = 0; i < 16; i++) {
      for (let bit = 0; bit < 4; bit++) {
        const j = i ^ (1 << bit);
        if (j <= i) continue;
        const a = pts[i], b = pts[j];
        const col = (bit === 3 || (!a.outer && !b.outer)) ? '%23d97706' : '%2327272a';
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="2.1" stroke-linecap="round"/>`;
      }
    }

    link.type = 'image/svg+xml';
    link.href = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${lines}</svg>`;
  }

  tick();
  try {
    const wBlob = new Blob(['setInterval(() => postMessage(0), 120);'], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(wBlob));
    worker.onmessage = tick;
  } catch (_) {
    setInterval(tick, 120);
  }
})();

// Evidence Tabs (V11 / V12 / Motor C++)
let activeGenKey = 'v11';
let GEN_DATA = {
  v11: {
    title: 'Tesseract V11 — Modelo Principal (278.4M // 96 Camadas Lógicas)',
    desc: 'Modelo ativo de demonstração com 278.362.515 parâmetros reais distribuídos em 264 tensores, entregando 96 camadas lógicas de profundidade em precisão nativa FP32 sem quantização destrutiva.',
    bullets: [
      '96 camadas lógicas efetivas com integridade numérica total (0 NaNs / 0 Infs)',
      'Pré-treino estável até 10.000 passos + SFT concluído em 600 passos (805.5 MB)',
      'Vocabulário amplo de 100.352 tokens e janela de contexto de 2.048 tokens',
      'Memória associativa proprietária com consumo constante para execução local previsível'
    ],
    stats: [
      { k: 'Parâmetros Reais', v: '278.36M' },
      { k: 'Profundidade Lógica', v: '96 Camadas' },
      { k: 'Vocabulário', v: '100.352' },
      { k: 'Treino Concluído', v: '10K + 600 SFT' }
    ]
  },
  v12: {
    title: 'Tesseract V12 — Prova de Conceito P&D (Próxima Geração)',
    desc: 'Protótipo experimental de 17.96M parâmetros que comprova que a próxima geração da arquitetura pode ser ainda mais leve, rápida e eficiente que a V11 quando treinada em escala.',
    bullets: [
      'Validação técnica de uma geração ainda mais compacta (71.8 MB em protótipo)',
      'Comprova ganho adicional de eficiência por parâmetro em relação à V11',
      '100% de estabilidade estrutural nos testes de laboratório (0 NaNs / 0 Infs)',
      'Alvo principal dos recursos de GPU e investimento para pré-treino em escala'
    ],
    stats: [
      { k: 'Status', v: 'P&D / PoC' },
      { k: 'Protótipo Validado', v: '17.96M' },
      { k: 'Objetivo vs V11', v: 'Mais Leve' },
      { k: 'Estabilidade', v: '100% (0 NaNs)' }
    ]
  },
  v10: {
    title: 'Motor Nativo C++ — Execução Local em CPU',
    desc: 'Motor de inferência proprietário sem dependência de frameworks pesados ou GPUs dedicadas, projetado para rodar em escritórios, clínicas e servidores locais.',
    bullets: [
      'Consumo médio de apenas 862 MB de RAM em CPU convencional',
      'RAG Local integrado com busca ultrarrápida abaixo de 2 ms',
      'Distribuição em binários compilados fechados (proteção total de IP)',
      'Pronto para enclaves confidenciais e appliances plug-and-play'
    ],
    stats: [
      { k: 'Consumo RAM', v: '862 MB' },
      { k: 'Latência RAG', v: '< 2 ms' },
      { k: 'Velocidade CPU', v: '8+ tok/s' },
      { k: 'Dependência GPU', v: '0 (Opcional)' }
    ]
  }
};

function renderBenchTrack() {
  const track = document.getElementById('benchTrack');
  if (!track) return;
  const keys = ['v11', 'v12', 'v10'];
  track.innerHTML = keys.map((key) => {
    const d = GEN_DATA[key];
    return `
      <div class="bench-panel">
        <div>
          <h3 style="font-size:20px; color:#e0f2fe; margin-bottom:10px;">${d.title}</h3>
          <p style="color:#94a3b8; font-size:14px; margin-bottom:14px;">${d.desc}</p>
          <ul style="padding-left:18px; color:#cbd5e1; font-size:13.5px;">
            ${d.bullets.map((x) => `<li style="margin-bottom:6px;">${x}</li>`).join('')}
          </ul>
        </div>
        <div class="stat-list">
          ${d.stats.map((s) => `
            <div class="stat-box">
              <div class="k">${s.k}</div>
              <div class="v">${s.v}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function selectGen(key) {
  activeGenKey = key;
  const buttons = document.querySelectorAll('#evidencias .tab-btn');
  buttons.forEach((b) => b.classList.remove('active'));
  const idx = key === 'v11' ? 0 : (key === 'v12' ? 1 : 2);
  if (buttons[idx]) buttons[idx].classList.add('active');

  const track = document.getElementById('benchTrack');
  if (track) {
    if (!track.children.length) renderBenchTrack();
    track.style.transform = `translateX(-${idx * 33.3333}%)`;
  }
}

let STORY_META = [
  'FASE 01 // +1,5 ANOS · PESQUISA SOLO',
  'FASE 02 // V1-V3 · SUPERPOSIÇÃO DESCARTADA',
  'FASE 03 // V4-V8 · ESTABILIDADE 6.29M TOKENS',
  'FASE 04 // V9-V10 · A100 & ANDROID FP16',
  'FASE 05 // V11 VALIDADA · V12 PRÓXIMA GERAÇÃO',
  'FASE 06 // SERVIDOR C++ · SEGURANÇA BLACK-BOX'
];

function selectStory(idx) {
  activeStoryStep = idx;
  const buttons = document.querySelectorAll('#historia .story-tab');
  buttons.forEach((b, i) => b.classList.toggle('active', i === idx));

  const track = document.getElementById('storyTrack');
  if (track) {
    track.style.transform = `translateX(-${idx * 16.6667}%)`;
  }
  const meta = document.getElementById('storyCanvasMeta');
  if (meta && STORY_META[idx]) {
    meta.textContent = STORY_META[idx];
  }
}

// ROI Calculator (APIs Comerciais vs Servidor Nuvem Tesseract vs Hardware Local)
function calcROI() {
  const r = tJs('roi', {
    locale: 'pt-BR', currency: 'R$', fx_divisor: 1,
    per_day: '/ dia', tokens: 'tokens',
    per_year_local: '/ ano (Local)', monthly_vol: 'Volume mensal',
    million_tokens: 'M tokens', commercial_api: 'API Comercial (terceiros)',
    per_month: '/mês', cloud_prefix: 'Nuvem Tesseract',
    savings_prefix: 'econ.', per_year: '/ano', local_hw: 'Hardware Local (energia)'
  });
  const cur = r.currency || 'R$';
  const div = r.fx_divisor || 1;
  const curPrefix = cur === '$' ? '$' : 'R$ ';
  const req = parseInt(document.getElementById('rngReq').value, 10) || 5000;
  const tok = parseInt(document.getElementById('rngTok').value, 10) || 3000;
  document.getElementById('lblReq').textContent = `${req.toLocaleString(r.locale)} ${r.per_day}`;
  document.getElementById('lblTok').textContent = `${tok.toLocaleString(r.locale)} ${r.tokens}`;

  const tokensPerMonth = req * tok * 30;
  const mTokens = tokensPerMonth / 1e6;

  // 1. APIs comerciais (~US$ 3.00 / 1M tokens * R$ 5.80 = R$ 17.40 / 1M)
  const apiMonth = (mTokens * 3.0 * 5.8) / div;
  // 2. Servidor Nuvem Tesseract (piso de instancia R$ 250/mes ou ~R$ 2.20 / 1M tokens em GPU dedicada)
  const cloudTesseractMonth = Math.max(250, mTokens * 2.2) / div;
  // 3. Hardware Local (energia estimada ~R$ 300/mes)
  const localMonth = 300 / div;

  const saveLocalYear = Math.max(0, (apiMonth - localMonth) * 12);
  const saveCloudYear = Math.max(0, (apiMonth - cloudTesseractMonth) * 12);
  const effPer1M = mTokens > 0 ? (cloudTesseractMonth / mTokens) : 0;

  document.getElementById('roiSavings').textContent = `${curPrefix}${Math.round(saveLocalYear).toLocaleString(r.locale)} ${r.per_year_local}`;
  document.getElementById('roiDetails').innerHTML = `
    <div class="roi-row"><span>${r.monthly_vol}</span><b>${mTokens.toFixed(1)}${r.million_tokens}</b></div>
    <div class="roi-row"><span>${r.commercial_api}</span><b>${curPrefix}${Math.round(apiMonth).toLocaleString(r.locale)}${r.per_month}</b></div>
    <div class="roi-row"><span>${r.cloud_prefix} (~${curPrefix}${effPer1M.toFixed(2)}/1M)</span><b>${curPrefix}${Math.round(cloudTesseractMonth).toLocaleString(r.locale)}${r.per_month} (${r.savings_prefix} ${curPrefix}${Math.round(saveCloudYear).toLocaleString(r.locale)}${r.per_year})</b></div>
    <div class="roi-row"><span>${r.local_hw}</span><b>~${curPrefix}${Math.round(localMonth)}${r.per_month}</b></div>
  `;
}

// Demo / Investment Form
const INVEST_CONTACT_EMAIL = 'tesseract.ai.contact@gmail.com';
const INVEST_ENDPOINT = 'https://formsubmit.co/ajax/tesseract.ai.contact@gmail.com';
let lastLeadSummary = '';

function toggleMobileNav(forceClose, ev) {
  if (ev) ev.stopPropagation();
  const drawer = document.getElementById('mobileDrawer');
  const btn = document.getElementById('navToggle');
  if (!drawer || !btn) return;
  const isOpen = !drawer.hasAttribute('hidden');
  if (forceClose || isOpen) {
    drawer.setAttribute('hidden', '');
    btn.setAttribute('aria-expanded', 'false');
  } else {
    drawer.removeAttribute('hidden');
    btn.setAttribute('aria-expanded', 'true');
  }
}

function toggleMobileTooltip(el, ev) {
  if (ev) ev.stopPropagation();
  const wasOpen = el.classList.contains('open');
  document.querySelectorAll('#csMenu .cs-info.open').forEach((n) => n.classList.remove('open'));
  if (!wasOpen) el.classList.add('open');
}

function toggleCustomSelect(forceClose, ev) {
  if (ev) ev.stopPropagation();
  const menu = document.getElementById('csMenu');
  const trigger = document.getElementById('csTrigger');
  if (!menu || !trigger) return;
  const isOpen = !menu.hasAttribute('hidden');
  if (forceClose || isOpen) {
    menu.setAttribute('hidden', '');
    trigger.setAttribute('aria-expanded', 'false');
  } else {
    menu.removeAttribute('hidden');
    trigger.setAttribute('aria-expanded', 'true');
  }
}

function selectCustomOption(el) {
  const val = el.getAttribute('data-value');
  const input = document.getElementById('fType');
  const label = document.getElementById('csLabel');
  if (input) input.value = val;
  if (label) label.textContent = val;
  document.querySelectorAll('#csMenu .cs-option').forEach((opt) => {
    opt.classList.toggle('selected', opt === el);
  });
  toggleCustomSelect(true);
}

document.addEventListener('click', (e) => {
  const wrap = document.getElementById('investCustomSelect');
  if (wrap && !wrap.contains(e.target)) {
    toggleCustomSelect(true);
    document.querySelectorAll('#csMenu .cs-info.open').forEach((n) => n.classList.remove('open'));
  }
  const navbar = document.querySelector('.navbar');
  if (navbar && !navbar.contains(e.target)) {
    toggleMobileNav(true);
  }
});

function copyLeadSummary() {
  if (!lastLeadSummary) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(lastLeadSummary).then(() => {
      const fb = document.getElementById('copyLeadFeedback');
      if (fb) fb.textContent = tJs('form.copied', 'Resumo copiado.');
    }).catch(() => {});
  }
}

async function submitDemoForm(e) {
  e.preventDefault();
  const f = tJs('form', {
    copied: 'Resumo copiado.',
    sent: 'Interesse enviado para',
    saved: 'Registro salvo para',
    btn_email: 'Enviar por E-mail',
    btn_copy: 'Copiar Resumo',
    summary_header: 'INTERESSE // TESSERACT P&D',
    summary_name: 'Nome/Fundo',
    summary_email: 'E-mail',
    summary_type: 'Modalidade',
    summary_msg: 'Detalhes',
    summary_date: 'Data',
    not_informed: 'Não informado',
    mail_subject: '[Tesseract] Interesse -'
  });
  const name = document.getElementById('fName').value.trim();
  const email = document.getElementById('fEmail').value.trim();
  const type = document.getElementById('fType').value;
  const msg = document.getElementById('fMsg').value.trim();
  const status = document.getElementById('formStatus');
  const payload = { name, email, type, msg, acknowledged_rd_risk: true, lang: currentLang, ts: new Date().toISOString() };

  try {
    const list = JSON.parse(localStorage.getItem('tesseract_leads') || '[]');
    list.push(payload);
    localStorage.setItem('tesseract_leads', JSON.stringify(list));
  } catch (_) {}

  lastLeadSummary = [
    f.summary_header,
    `${f.summary_name}: ${name}`,
    `${f.summary_email}: ${email}`,
    `${f.summary_type}: ${type}`,
    `${f.summary_msg}: ${msg || f.not_informed}`,
    `${f.summary_date}: ${new Date().toLocaleString(currentLang === 'pt-br' ? 'pt-BR' : 'en-US')}`
  ].join('\n');

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const origBtnText = submitBtn ? submitBtn.textContent : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = currentLang === 'pt-br' ? 'Enviando...' : 'Sending...';
  }

  let sentRemote = false;
  let remoteError = '';
  if (INVEST_ENDPOINT) {
    try {
      const res = await fetch(INVEST_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          _subject: `${f.mail_subject} ${name}`,
          _captcha: 'false',
          name,
          email,
          type,
          message: msg || f.not_informed,
          language: currentLang,
          rd_disclaimer_acknowledged: 'Sim'
        })
      });
      const data = await res.json().catch(() => ({}));
      sentRemote = res.ok && (data.success === 'true' || data.success === true);
      if (!sentRemote && data.message) {
        remoteError = String(data.message);
      }
    } catch (err) {
      remoteError = err && err.message ? err.message : '';
    }
  }

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = origBtnText;
  }

  const mailSubject = encodeURIComponent(`${f.mail_subject} ${name}`);
  const mailBody = encodeURIComponent(lastLeadSummary);
  const mailHref = `mailto:${INVEST_CONTACT_EMAIL}?subject=${mailSubject}&body=${mailBody}`;

  status.innerHTML = `
    <div style="margin-top:8px;padding:10px 12px;border:1px solid rgba(52,211,153,0.35);border-radius:4px;background:rgba(52,211,153,0.08);color:var(--text);font-size:12px;">
      <div style="color:${sentRemote ? 'var(--ok)' : 'var(--warn)'};font-weight:600;margin-bottom:6px;">
        ${sentRemote ? `${f.sent} ${escapeHtml(name)}.` : `${f.saved} ${escapeHtml(name)}.`}
      </div>
      ${remoteError ? `<div style="color:var(--muted);font-size:11px;margin-bottom:6px;">${escapeHtml(remoteError)}</div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <a href="${mailHref}" class="btn btn-outline" style="padding:5px 10px;font-size:11px;">${f.btn_email}</a>
        <button type="button" onclick="copyLeadSummary()" class="btn btn-outline" style="padding:5px 10px;font-size:11px;">${f.btn_copy}</button>
        <span id="copyLeadFeedback" style="color:var(--muted);font-size:11px;"></span>
      </div>
    </div>
  `;
  e.target.reset();
}

selectGen('v11');
calcROI();

// Horizontal Navigation Controller
const SECTION_NAMES = [
  { id: 'top', label: '01 // INÍCIO' },
  { id: 'historia', label: '02 // HISTÓRIA' },
  { id: 'solucao', label: '03 // SOLUÇÃO' },
  { id: 'comparativo', label: '04 // COMPARATIVO' },
  { id: 'evidencias', label: '05 // PROVAS' },
  { id: 'demo', label: '06 // DEMO PYTHON' },
  { id: 'b2b', label: '07 // B2B & ROI' },
  { id: 'beneficios', label: '08 // BENEFÍCIOS' },
  { id: 'investimento', label: '09 // INVESTIR' }
];

let currentSecIdx = 0;
let wheelLock = false;
let programScrolling = false;
let scrollLockTimer = null;

function goToSection(idxOrId) {
  const scroller = document.getElementById('hScroller');
  if (!scroller) return;
  let idx = typeof idxOrId === 'number'
    ? idxOrId
    : SECTION_NAMES.findIndex((s) => s.id === idxOrId);
  if (idx < 0) idx = 0;
  if (idx >= SECTION_NAMES.length) idx = SECTION_NAMES.length - 1;
  currentSecIdx = idx;
  programScrolling = true;
  if (scrollLockTimer) clearTimeout(scrollLockTimer);
  scrollLockTimer = setTimeout(() => { programScrolling = false; }, 1600);
  updateNavHUD(idx);
  scroller.scrollTo({ left: idx * window.innerWidth, behavior: 'smooth' });
}

function stepSection(delta) {
  goToSection(currentSecIdx + delta);
}

let lastDemoActive = false;
let swipeHintDismissed = false;

function dismissSwipeHint() {
  if (swipeHintDismissed) return;
  swipeHintDismissed = true;
  const hint = document.getElementById('mobileSwipeHint');
  if (hint) hint.classList.add('hidden');
}

function updateNavHUD(idx) {
  if (idx > 0) dismissSwipeHint();
  const sec = SECTION_NAMES[idx];
  const lbl = document.getElementById('hLabel');
  if (lbl && sec) lbl.textContent = sec.label;
  document.querySelectorAll('.h-dot').forEach((d, i) => d.classList.toggle('active', i === idx));
  document.querySelectorAll('.nav-links a, .mobile-drawer a').forEach((a) => {
    const target = (a.getAttribute('href') || '').replace('#', '');
    a.classList.toggle('active', sec && target === sec.id);
  });

  const isDemo = Boolean(sec && sec.id === 'demo');
  if (isDemo && !lastDemoActive && typeof replayDemo === 'function') {
    replayDemo(false);
  } else if (!isDemo && lastDemoActive && typeof demoTimer !== 'undefined' && demoTimer) {
    clearTimeout(demoTimer);
    demoTimer = null;
  }
  lastDemoActive = isDemo;
}

(function initHorizontalNav() {
  const scroller = document.getElementById('hScroller');
  const dotsWrap = document.getElementById('hDots');
  if (!scroller || !dotsWrap) return;

  dotsWrap.innerHTML = SECTION_NAMES.map((s, i) =>
    `<button class="h-dot ${i === 0 ? 'active' : ''}" onclick="goToSection(${i})" title="${s.label}"></button>`
  ).join('');

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = (link.getAttribute('href') || '').replace('#', '');
      if (SECTION_NAMES.some((s) => s.id === id)) {
        e.preventDefault();
        goToSection(id);
      }
    });
  });

  scroller.addEventListener('scroll', () => {
    const targetX = currentSecIdx * window.innerWidth;
    if (programScrolling) {
      if (Math.abs(scroller.scrollLeft - targetX) < 4) {
        programScrolling = false;
        if (scrollLockTimer) { clearTimeout(scrollLockTimer); scrollLockTimer = null; }
      }
      return;
    }
    const idx = Math.round(scroller.scrollLeft / Math.max(1, window.innerWidth));
    if (idx !== currentSecIdx && idx >= 0 && idx < SECTION_NAMES.length) {
      currentSecIdx = idx;
      updateNavHUD(idx);
    }
  });

  scroller.addEventListener('scrollend', () => {
    programScrolling = false;
    if (scrollLockTimer) { clearTimeout(scrollLockTimer); scrollLockTimer = null; }
  });

  scroller.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    if (wheelLock) { e.preventDefault(); return; }
    const activeSec = scroller.children[currentSecIdx];
    if (activeSec && activeSec.scrollHeight > activeSec.clientHeight + 4) {
      const atTop = activeSec.scrollTop <= 0 && e.deltaY < 0;
      const atBot = activeSec.scrollTop + activeSec.clientHeight >= activeSec.scrollHeight - 2 && e.deltaY > 0;
      if (!atTop && !atBot) return;
    }
    e.preventDefault();
    wheelLock = true;
    stepSection(e.deltaY > 0 ? 1 : -1);
    setTimeout(() => { wheelLock = false; }, 420);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight') stepSection(1);
    if (e.key === 'ArrowLeft') stepSection(-1);
  });

  window.addEventListener('resize', () => {
    scroller.scrollTo({ left: currentSecIdx * window.innerWidth, behavior: 'auto' });
  });
})();

// V11 Python CPU Demo Player
let demoPayload = null;
let activeDemoIdx = 0;
let demoTimer = null;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderDemoMeta() {
  const listEl = document.getElementById('demoList');
  const hwEl = document.getElementById('demoHw');
  if (!listEl || !hwEl || !demoPayload) return;
  const d = tJs('demo', {
    ram_label: 'RAM Processo',
    engine_label: 'Motor C++ / PyTorch',
    ttft_label: 'TTFT Médio PyTorch',
    speed_badge: '7.0 tok/s C++'
  });
  const m = demoPayload.meta;
  const shortCpu = (m.cpu || 'CPU').replace(/\(R\)|\(TM\)|CPU|@/gi, '').trim().slice(0, 36);
  hwEl.innerHTML = `
    <div>CPU<b>${escapeHtml(shortCpu)}</b></div>
    <div>${d.ram_label}<b>${m.ram_mb.toFixed(0)} MB</b></div>
    <div>${d.engine_label}<b>7.0 / ${m.avg_tok_per_sec.toFixed(2)} tok/s</b></div>
    <div>${d.ttft_label}<b>${m.avg_ttft_ms.toFixed(0)} ms</b></div>
  `;

  listEl.innerHTML = demoPayload.examples.map((ex, i) => `
    <button class="demo-item ${i === activeDemoIdx ? 'active' : ''}" onclick="selectDemo(${i})">
      <span>${escapeHtml(ex.title)}</span>
      <span class="spd">${d.speed_badge}</span>
    </button>
  `).join('');
}

async function initDemoPlayer() {
  const listEl = document.getElementById('demoList');
  const hwEl = document.getElementById('demoHw');
  if (!listEl || !hwEl) return;
  try {
    const res = await fetch('v11_demo_data.json');
    if (!res.ok) throw new Error('v11_demo_data.json indisponivel');
    demoPayload = await res.json();
  } catch (err) {
    document.getElementById('demoCode').textContent = tJs('demo.loading_err', 'Carregando dados de benchmark...');
    return;
  }

  renderDemoMeta();
  const startActive = SECTION_NAMES[currentSecIdx] && SECTION_NAMES[currentSecIdx].id === 'demo';
  replayDemo(!startActive);
}

function selectDemo(idx) {
  activeDemoIdx = idx;
  document.querySelectorAll('.demo-item').forEach((el, i) => {
    el.classList.toggle('active', i === idx);
  });
  replayDemo(false);
}

function replayDemo(instant) {
  if (demoTimer) {
    clearTimeout(demoTimer);
    demoTimer = null;
  }
  if (!demoPayload || !demoPayload.examples[activeDemoIdx]) return;
  const ex = demoPayload.examples[activeDemoIdx];
  const codeEl = document.getElementById('demoCode');
  const titleEl = document.getElementById('demoTitle');
  const leftEl = document.getElementById('demoStatsLeft');
  const rightEl = document.getElementById('demoStatsRight');

  const d = tJs('demo', {
    title_suffix: 'V11 SFT (FP32)',
    tokens_generated: 'Tokens gerados',
    stream_start: 'Iniciando stream em velocidade C++ (~7.0 tok/s)...',
    cpp_done: 'Motor C++: ~7.0 tok/s',
    cpp_live: 'Velocidade C++: ~7.0 tok/s',
    pytorch_label: 'PyTorch'
  });

  titleEl.textContent = `${ex.title} — ${d.title_suffix}`;
  const promptHtml = `<span class="prompt-part">${escapeHtml(ex.prompt)}</span>`;
  const cppTps = 7.0;
  const cppStepMs = 1000.0 / cppTps;

  if (instant) {
    const fullGen = ex.tokens.map(t => t.text).join('');
    codeEl.innerHTML = `${promptHtml}<span class="gen-part">${escapeHtml(fullGen)}</span>`;
    leftEl.textContent = `${d.tokens_generated}: ${ex.num_tokens} / ${ex.num_tokens}`;
    rightEl.textContent = `${d.cpp_done} (${(ex.num_tokens / cppTps).toFixed(2)}s) | ${d.pytorch_label}: ${ex.tok_per_sec.toFixed(2)} tok/s`;
    return;
  }

  let tokIdx = 0;
  let accText = '';
  codeEl.innerHTML = `${promptHtml}<span class="gen-part"></span><span class="cursor"></span>`;
  leftEl.textContent = `${d.tokens_generated}: 0 / ${ex.num_tokens}`;
  rightEl.textContent = d.stream_start;

  function step() {
    if (tokIdx >= ex.tokens.length) {
      codeEl.innerHTML = `${promptHtml}<span class="gen-part">${escapeHtml(accText)}</span>`;
      rightEl.textContent = `${d.cpp_done} (${(ex.num_tokens / cppTps).toFixed(2)}s) | ${d.pytorch_label}: ${ex.tok_per_sec.toFixed(2)} tok/s`;
      return;
    }
    const tk = ex.tokens[tokIdx];
    accText += tk.text;
    tokIdx++;
    codeEl.innerHTML = `${promptHtml}<span class="gen-part">${escapeHtml(accText)}</span><span class="cursor"></span>`;
    codeEl.scrollTop = codeEl.scrollHeight;
    leftEl.textContent = `${d.tokens_generated}: ${tokIdx} / ${ex.num_tokens}`;
    rightEl.textContent = `${d.cpp_live} (${cppStepMs.toFixed(0)} ms/tok) | ${d.pytorch_label}: ${ex.tok_per_sec.toFixed(2)} tok/s`;

    demoTimer = setTimeout(step, cppStepMs);
  }

  demoTimer = setTimeout(step, cppStepMs);
}

initDemoPlayer();
loadLanguage(detectLocale());
