/**
 * 更多專案 (projects/index.html): lays out js/projects-data.js, and for each project puts the way in that fits
 * the visitor's device first (an iPhone gets the App Store, Chrome on a laptop the Chrome Web Store, a Mac in
 * Safari the Mac app). The rest wait under 其他平台. Same paper, faces and hand-drawn controls as the home page.
 */
import { GROUPS, PROJECTS } from './projects-data.js';
import { CAST } from './cast.js';
import { puppetEl, reach, mmPerUnit } from './puppet.js';
import { organicButton, organicBare, organicDivider, arrowUpRightIcon, wobRect, makePrng, wavyLine, INK, INK_STRONG } from './organic.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reducedMotion.matches;
const langOf = () => (document.documentElement.dataset.lang === 'en' ? 'en' : 'zh');

// ── who is visiting ─────────────────────────────────────────────────────

/** The visitor's system and browser, from the user agent (iPadOS asks for the desktop site and says Macintosh). */
export function detectEnv(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints || 0) {
  const ipadAsMac = /Macintosh/.test(ua) && touchPoints > 1;
  const os = /iPhone|iPad|iPod/.test(ua) || ipadAsMac
    ? 'ios'
    : /Android/.test(ua)
      ? 'android'
      : /CrOS/.test(ua)
        ? 'chromeos'
        : /Macintosh|Mac OS X/.test(ua)
          ? 'mac'
          : /Windows/.test(ua)
            ? 'windows'
            : /Linux/.test(ua)
              ? 'linux'
              : 'other';
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? 'edge'
    : /OPR\/|Opera/.test(ua)
      ? 'opera'
      : /Firefox|FxiOS/.test(ua)
        ? 'firefox'
        : /CriOS/.test(ua)
          ? 'chrome'
          : /Chrome\//.test(ua)
            ? 'chrome'
            : /Safari\//.test(ua)
              ? 'safari'
              : 'other';
  const mobile = os === 'ios' || os === 'android';
  // A desktop Chromium can add extensions from the Chrome Web Store.
  const chromium = !mobile && ['chrome', 'edge', 'opera'].includes(browser);
  return { os, browser, mobile, chromium, desktop: !mobile };
}

/** How well each kind of link suits this visitor (0 = not for them). The highest one becomes the big button. */
const FIT = {
  web: (e) => (e.mobile ? 55 : 60),
  ios: (e) => (e.os === 'ios' ? 100 : 0),
  android: (e) => (e.os === 'android' ? 100 : 0),
  mac: (e) => (e.os === 'mac' ? 88 : 0),
  'mac-safari': (e) => (e.os === 'mac' ? (e.browser === 'safari' ? 96 : 80) : 0),
  'mac-store': (e) => (e.os === 'mac' ? (e.browser === 'safari' ? 96 : 85) : 0),
  windows: (e) => (e.os === 'windows' ? 90 : 0),
  chrome: (e) => (e.chromium ? 94 : e.desktop ? 30 : 0),
  'chrome-zip': (e) => (e.chromium ? 60 : e.desktop ? 20 : 0),
  brew: (e) => (e.os === 'mac' ? 50 : 0),
  site: () => 15,
};

const KIND = {
  web: { name: { zh: '網頁版', en: 'Web' }, go: { zh: '開啟', en: 'Open' } },
  ios: { name: { zh: 'iPhone、iPad', en: 'iPhone & iPad' }, go: { zh: 'App Store 下載', en: 'App Store' } },
  android: { name: { zh: 'Android', en: 'Android' }, go: { zh: 'Google Play 下載', en: 'Google Play' } },
  mac: { name: { zh: 'Mac', en: 'Mac' }, go: { zh: '下載 Mac 版', en: 'Download for Mac' } },
  'mac-safari': { name: { zh: 'Mac 的 Safari', en: 'Safari on Mac' }, go: { zh: '下載 Mac 版', en: 'Download for Mac' } },
  'mac-store': { name: { zh: 'Mac', en: 'Mac' }, go: { zh: 'Mac App Store 下載', en: 'Mac App Store' } },
  windows: { name: { zh: 'Windows', en: 'Windows' }, go: { zh: '下載 Windows 版', en: 'Download for Windows' } },
  chrome: { name: { zh: 'Chrome 擴充功能', en: 'Chrome extension' }, go: { zh: '加到 Chrome', en: 'Add to Chrome' } },
  'chrome-zip': { name: { zh: 'Chrome（手動安裝）', en: 'Chrome (manual install)' }, go: { zh: '下載安裝檔', en: 'Download the zip' } },
  brew: { name: { zh: 'Homebrew', en: 'Homebrew' }, go: { zh: '複製安裝指令', en: 'Copy the install command' } },
  site: { name: { zh: '官方網站', en: 'Website' }, go: { zh: '看官方網站', en: 'Visit the website' } },
};

const SOON = { zh: '即將推出', en: 'Coming soon' };

/** Ranks a project's links for this visitor: [primary, ...others]. */
export function rank(get, env) {
  const scored = get.map((g, i) => ({ g, i, fit: (FIT[g.kind] || (() => 0))(env) }));
  scored.sort((a, b) => b.fit - a.fit || a.i - b.i);
  let top = scored[0];
  if (top.fit === 0) top = scored.find((s) => !s.g.soon) || top; // nothing for this device: the first real link
  else if (top.g.soon) {
    // The best fit is still in review: offer a live one that also suits them, if any.
    const live = scored.find((s) => !s.g.soon && s.fit >= 50);
    if (live) top = live;
  }
  return [top.g, ...scored.filter((s) => s !== top).map((s) => s.g)];
}

// ── building the page ───────────────────────────────────────────────────

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k);
  return el;
};
/** Both languages in the page, one showing (the site's data-l switch). */
const both = (t, tag = 'span', attrs = {}) => [
  h(tag, { ...attrs, 'data-l': 'zh' }, t.zh),
  h(tag, { ...attrs, 'data-l': 'en', lang: 'en' }, t.en),
];
const arrow = () => {
  const s = h('span', { class: 'arrow', 'aria-hidden': 'true' });
  s.innerHTML = arrowUpRightIcon();
  return s;
};
const NEW_TAB = { zh: '（另開新分頁）', en: ' (opens in a new tab)' };

const live = h('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });

// The copy and done marks, in the pen of the site's other icons (js/organic.js): two sheets, a tick.
const ICON_SVG = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${INK_STRONG}" stroke-linecap="round" ` +
  `stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
const COPY_ICON = ICON_SVG(
  '<path d="M9.1,8.9 C12.6,8.6 16.4,8.7 19.9,8.9 C20.2,12.6 20.1,16.4 19.9,20.0 C16.3,20.3 12.6,20.2 9.0,19.9 C8.8,16.3 8.8,12.6 9.1,8.9 Z"/>' +
    '<path d="M15.0,5.6 C14.9,4.9 14.9,4.4 14.9,4.0 C11.3,3.8 7.6,3.8 4.1,4.1 C3.9,7.7 3.9,11.3 4.1,14.9 C4.6,15.0 5.2,15.0 5.8,15.0"/>',
);
const DONE_ICON = ICON_SVG('<path d="M4.6,12.9 C6.6,14.4 8.3,16.2 9.8,18.3 C12.4,13.6 15.6,9.4 19.6,5.9"/>');
const GITHUB_ICON = ICON_SVG(
  '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 ' +
    '20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 ' +
    '5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>',
);

const COPY_LABEL = { zh: '複製指令', en: 'Copy the command' };
const SOURCE_LABEL = { zh: '原始碼（GitHub）', en: 'Source (GitHub)' };

/** Elements whose aria-label and title follow the language switch: [el, {zh, en}, suffix?]. */
const labelled = [];
function label(el, t, suffix) {
  labelled.push([el, t, suffix]);
  const lang = langOf();
  el.setAttribute('aria-label', t[lang] + (suffix ? suffix[lang] : ''));
  el.setAttribute('title', t[lang]);
}
function syncLabels() {
  const lang = langOf();
  for (const [el, t, suffix] of labelled) {
    const v = el.dataset.done != null && el.doneLabel ? el.doneLabel : t;
    el.setAttribute('aria-label', v[lang] + (suffix ? suffix[lang] : ''));
    el.setAttribute('title', v[lang]);
  }
}

async function copy(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // An older browser, or no permission: select the command so it can be copied by hand.
    const code = button.closest('.cmd')?.querySelector('code');
    if (code) getSelection().selectAllChildren(code);
  }
  const done = ok ? { zh: '已複製', en: 'Copied' } : { zh: '請手動複製', en: 'Copy it by hand' };
  clearTimeout(button.doneTimer);
  button.dataset.done = ok ? 'ok' : 'manual';
  button.doneLabel = done;
  if (ok) button.querySelector('.cmd-icon').innerHTML = DONE_ICON;
  syncLabels();
  button.doneTimer = setTimeout(() => {
    button.querySelector('.cmd-icon').innerHTML = COPY_ICON;
    delete button.dataset.done;
    button.doneLabel = null;
    syncLabels();
  }, 1800);
  live.textContent = done[langOf()];
}

/** A command with its copy button: an icon, named for screen readers. */
function cmdLine(cmd, seed) {
  const icon = h('span', { class: 'cmd-icon', 'aria-hidden': 'true' });
  icon.innerHTML = COPY_ICON;
  const btn = h('button', { type: 'button', class: 'cmd-copy' }, icon);
  label(btn, COPY_LABEL);
  btn.addEventListener('click', () => copy(cmd, btn));
  organicBare(btn, { seed });
  return h('div', { class: 'cmd' }, h('code', {}, cmd), btn);
}

/** The source on GitHub as a ghost icon button, when it's the only other way in. */
function repoButton(url, seed) {
  const a = h('a', { class: 'p-repo', href: url, target: '_blank', rel: 'noopener' });
  a.innerHTML = GITHUB_ICON;
  label(a, SOURCE_LABEL, NEW_TAB);
  organicBare(a, { seed });
  return a;
}

/** The big button for a project. */
function primaryButton(g, seed) {
  const k = KIND[g.kind];
  if (g.soon) {
    return h(
      'p',
      { class: 'go go--soon' },
      h('span', { class: 'go-soon-name' }, ...both(k.name)),
      h('span', { class: 'go-soon-tag' }, ...both(SOON)),
    );
  }
  if (g.cmd) return h('div', { class: 'go go--cmd' }, cmdLine(g.cmd, seed));
  if (g.elsewhere) {
    // Nothing here runs on this phone: say where it does instead of offering a file it can't use.
    return h(
      'p',
      { class: 'go go--soon go--elsewhere' },
      h('span', { class: 'go-soon-name' }, ...both(KIND[g.kind === 'chrome-zip' ? 'chrome' : g.kind].name)),
      h('span', { class: 'go-soon-tag' }, ...both({ zh: '請用電腦開啟', en: 'Open on a computer' })),
    );
  }
  const label = k.go;
  const a = h(
    'a',
    { class: 'go go--link', href: g.url, target: '_blank', rel: 'noopener' },
    h('span', { class: 'o-label' }, ...both(label), arrow(), h('span', { class: 'visually-hidden' }, ...both(NEW_TAB))),
  );
  organicButton(a, { variant: 'solid', seed });
  return a;
}

/** One line under 其他平台. */
function otherLine(g, seed) {
  const k = KIND[g.kind];
  const name = g.label || k.name;
  if (g.soon) {
    return h('li', { class: 'other other--soon' }, h('span', { class: 'other-name' }, ...both(name)), h('span', { class: 'soon-tag' }, ...both(SOON)));
  }
  if (g.cmd) return h('li', { class: 'other other--cmd' }, h('span', { class: 'other-name' }, ...both(name)), cmdLine(g.cmd, seed));
  const a = h(
    'a',
    { href: g.url, target: '_blank', rel: 'noopener' },
    h('span', { class: 'other-name' }, ...both(name)),
    g.req ? h('span', { class: 'other-req' }, ...both(g.req)) : null,
    arrow(),
    h('span', { class: 'visually-hidden' }, ...both(NEW_TAB)),
  );
  organicBare(a, { seed });
  return h('li', { class: 'other' }, a);
}

/** The platforms a project runs on, in a quiet line: 網頁版 · iPhone、iPad · Android. */
function platformLine(get) {
  const kinds = get.filter((g) => g.kind !== 'site' && g.kind !== 'brew' && g.kind !== 'chrome-zip');
  if (!kinds.length) return null;
  const items = kinds.map((g) =>
    h('li', { class: g.soon ? 'is-soon' : null }, ...both(KIND[g.kind].name), g.soon ? h('span', { class: 'soon-mini' }, ...both(SOON)) : null),
  );
  return h('ul', { class: 'platforms', 'aria-label': 'Platforms' }, items);
}

function media(p, eager) {
  const m = p.media;
  const alt = m.alt;
  let el;
  if (m.video) {
    // Muted, looping, inline; it only plays while on screen, and not at all if the visitor asked for less motion.
    el = h('video', {
      class: 'shot',
      muted: true,
      loop: true,
      playsinline: true,
      preload: 'none',
      poster: `../assets/projects/${m.video}-poster.webp`,
      width: 800,
      height: 500,
      'aria-label': alt.zh,
      'data-alt-en': alt.en,
      'data-alt-zh': alt.zh,
    });
    el.muted = true;
    el.append(
      h('source', { src: `../assets/projects/${m.video}.webm`, type: 'video/webm' }),
      h('source', { src: `../assets/projects/${m.video}.mp4`, type: 'video/mp4' }),
    );
  } else {
    el = h('img', {
      class: 'shot',
      src: `../assets/projects/${m.img}-1040.webp`,
      srcset: `../assets/projects/${m.img}-560.webp 560w, ../assets/projects/${m.img}-1040.webp 1040w`,
      sizes: '(max-width: 900px) calc(100vw - 40px), (max-width: 1200px) 38vw, 440px',
      width: 1040,
      height: 650,
      loading: eager ? 'eager' : 'lazy',
      decoding: 'async',
      alt: alt.zh,
      'data-alt-en': alt.en,
      'data-alt-zh': alt.zh,
    });
  }
  return h('figure', { class: 'p-media' }, el);
}

let seedN = 0;
const nextSeed = () => 101 + (seedN += 37);

function projectEl(p, env, index) {
  const head = h(
    'div',
    { class: 'p-copy' },
    h('h3', { class: 'p-name', id: `p-${p.id}` }, ...both(p.name)),
    p.by ? h('p', { class: 'p-by' }, ...both(p.by)) : null,
    h('p', { class: 'p-line' }, ...both(p.line)),
    p.note ? h('p', { class: 'p-note' }, ...both(p.note)) : null,
    p.get ? platformLine(p.get) : null,
  );

  let act;
  if (p.skills) {
    // Agent Skills: two skills, each with its own command.
    act = h(
      'ul',
      { class: 'p-skills' },
      p.skills.map((s) => {
        const src = h('a', { class: 'skill-src', href: s.repo, target: '_blank', rel: 'noopener' }, 'GitHub', arrow(), h('span', { class: 'visually-hidden' }, ...both(NEW_TAB)));
        organicBare(src, { seed: nextSeed() });
        return h(
          'li',
          { class: 'skill' },
          h('h4', { class: 'skill-name', lang: 'en' }, s.name),
          h('p', { class: 'skill-line' }, ...both(s.line)),
          cmdLine(s.cmd, nextSeed()),
          src,
        );
      }),
    );
    head.append(act);
    act = null;
  } else {
    let [first, ...rest] = rank(p.get, env);
    // On a phone, a desktop-only download (an extension zip, a Mac app) is no use: show where it runs instead.
    if (env.mobile && !first.soon && ['chrome-zip', 'chrome', 'mac', 'mac-safari', 'mac-store', 'windows', 'brew'].includes(first.kind)) {
      rest = [first, ...rest];
      first = { ...first, elsewhere: true };
    }
    const others = rest.map((g) => otherLine(g, nextSeed()));
    act = h('div', { class: 'p-act', 'data-primary': first.kind }, primaryButton(first, nextSeed()));
    if (first.req) act.append(h('p', { class: 'p-req' }, ...both(first.req)));
    if (!others.length && p.repo) {
      // Only the source besides: no fold to open, just the GitHub mark beside the button.
      act.classList.add('p-act--row');
      act.append(repoButton(p.repo, nextSeed()));
    } else if (others.length) {
      if (p.repo) others.push(otherLine({ kind: 'site', url: p.repo, label: SOURCE_LABEL }, nextSeed()));
      const sum = h('summary', {}, h('span', {}, ...both({ zh: '其他平台', en: 'Other platforms' })), chevron());
      organicBare(sum, { seed: nextSeed() });
      const det = h('details', { class: 'p-others' }, sum, h('ul', {}, others));
      // Open, the list takes the button's place, so the row doesn't grow; closed, the button comes back.
      det.addEventListener('toggle', () => act.toggleAttribute('data-open', det.open));
      act.append(det);
    }
  }

  return h(
    'li',
    { class: `p-item${p.skills ? ' p-item--skills' : ''}`, 'aria-labelledby': `p-${p.id}` },
    media(p, index < 2),
    head,
    act,
  );
}

function chevron() {
  const s = h('span', { class: 'chev', 'aria-hidden': 'true' });
  s.innerHTML =
    '<svg viewBox="0 0 18 12" focusable="false"><path d="M2 3.5 Q5.6 6.8 9 9.2 Q12.6 6.6 16 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return s;
}

function render() {
  const env = detectEnv();
  document.documentElement.dataset.os = env.os;
  document.documentElement.dataset.browser = env.browser;
  let i = 0;
  for (const g of GROUPS) {
    const list = document.querySelector(`[data-list='${g.id}']`);
    if (!list) continue;
    for (const p of PROJECTS.filter((x) => x.group === g.id)) list.append(projectEl(p, env, i++));
  }
  document.body.append(live);
}

/** Alt text follows the language switch. */
function syncAlt() {
  const lang = langOf();
  for (const el of document.querySelectorAll('[data-alt-zh]')) {
    const v = el.dataset[lang === 'en' ? 'altEn' : 'altZh'];
    if (el.tagName === 'IMG') el.alt = v;
    else el.setAttribute('aria-label', v);
  }
}

/** The short clips play only while they're on screen, and stay on their poster under reduced motion. */
function setupVideos() {
  const vids = [...document.querySelectorAll('video.shot')];
  if (!vids.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target;
        if (e.isIntersecting && !still()) {
          if (v.preload === 'none') {
            v.preload = 'auto';
            v.load();
          }
          v.play().catch(() => {});
        } else v.pause();
      }
    },
    { threshold: 0.35 },
  );
  vids.forEach((v) => io.observe(v));
  reducedMotion.addEventListener('change', () => vids.forEach((v) => (still() ? v.pause() : null)));
}

// ── language (as on the home page) ──────────────────────────────────────

const META = {
  zh: { title: '更多專案 — 陳念誠', description: '念誠做過的 App、網站和參與的開源專案，依你的裝置推薦下載方式。', toggle: '語言：中文。切換為英文 Switch to English' },
  en: { title: 'More projects — Nian-Cheng Chen', description: 'Apps, websites and open-source projects by Nian-Cheng Chen, with the right download for your device.', toggle: 'Language: English. Switch to Chinese 切換為中文' },
};

function applyLang(lang) {
  const root = document.documentElement;
  root.dataset.lang = lang;
  root.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  document.title = META[lang].title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', META[lang].description);
  document.getElementById('lang').setAttribute('aria-label', META[lang].toggle);
  syncAlt();
  syncLabels();
  document.dispatchEvent(new CustomEvent('lang:change'));
}

function setupLang() {
  const button = document.getElementById('lang');
  applyLang(langOf());
  button.addEventListener('click', () => {
    const next = langOf() === 'zh' ? 'en' : 'zh';
    applyLang(next);
    try {
      localStorage.setItem('lang', next);
    } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      history.replaceState(null, '', url);
    }
  });
  organicBare(button, { seed: 53 });
  langWash(button);
}

function langWash(button) {
  const NS = 'http://www.w3.org/2000/svg';
  const wash = h('span', { class: 'lang-wash', 'aria-hidden': 'true' });
  const sv = document.createElementNS(NS, 'svg');
  sv.setAttribute('focusable', 'false');
  const path = document.createElementNS(NS, 'path');
  sv.append(path);
  wash.append(sv);
  button.prepend(wash);
  let size = '';
  const place = () => {
    const on = button.querySelector(`.lang-opt[data-on='${langOf()}']`);
    if (!on || !button.offsetWidth) return;
    const pad = 8;
    const W = on.offsetWidth + pad * 2;
    const H = 30;
    const key = `${W}x${H}`;
    if (key !== size) {
      size = key;
      sv.setAttribute('width', W);
      sv.setAttribute('height', H);
      sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
      path.setAttribute('d', wobRect(W, H, 12, langOf() === 'zh' ? 61 : 67, Math.min(W, H) * 0.05));
    }
    wash.style.width = `${W}px`;
    wash.style.height = `${H}px`;
    wash.style.transform = `translate(${on.offsetLeft - pad}px, ${(button.offsetHeight - H) / 2}px)`;
  };
  place();
  requestAnimationFrame(() => wash.setAttribute('data-ready', ''));
  document.addEventListener('lang:change', () => requestAnimationFrame(place));
  new ResizeObserver(place).observe(button);
  document.fonts?.ready.then(place);
}

// ── the hand-drawn bits ─────────────────────────────────────────────────

function edgePath(seed) {
  const W = 1440;
  const H = 30;
  const rand = makePrng(seed);
  const pts = [];
  for (let i = 0; i <= 6; i++) pts.push([(i / 6) * W, H * (0.3 + 0.42 * rand())]);
  const f = (v) => +v.toFixed(1);
  let d = `M0,${H} L0,${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const k = (x1 - x0) / 2.6;
    d += ` C${f(x0 + k)},${f(y0)} ${f(x1 - k)},${f(y1)} ${f(x1)},${f(y1)}`;
  }
  return `${d} L${W},${H} Z`;
}

function setupHandDrawn() {
  for (const el of document.querySelectorAll('svg.edge')) {
    el.setAttribute('viewBox', '0 0 1440 30');
    el.setAttribute('preserveAspectRatio', 'none');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', edgePath(Number(el.dataset.edge)));
    el.append(p);
  }
  document.querySelectorAll('[data-divider]').forEach((el, i) => organicDivider(el, { seed: 17 + i * 11 }));
  const home = document.querySelector('.home-link');
  if (home) organicBare(home, { seed: 91 });
  const back = document.querySelector('.p-foot-home');
  if (back) organicBare(back, { seed: 311 });
  // A ground under 摺摺's feet: a pen line, not a shadow.
  for (const el of document.querySelectorAll('.ground')) {
    el.innerHTML =
      `<svg viewBox="0 -4 240 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
      `<path d="${wavyLine(240, 29, 1.6, 6)}" fill="none" stroke="currentColor" stroke-width="${INK}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
}

/** 摺摺 waves hello beside the title: the page's one moment of play. */
function setupPal() {
  const box = document.querySelector('.p-hero .pal');
  if (!box) return;
  const slug = box.dataset.pal;
  const rig = CAST[slug];
  const heightMm = 300;
  const k = mmPerUnit(slug, heightMm);
  const pose = { arms: { r: -35 }, wave: { arm: 'r', to: -65 }, tilt: 4, face: [10, 0], heightMm, blinkDelay: 0.8 };
  const top = Math.min(...rig.parts.filter((p) => p.name !== 'shadow').map((p) => p.y));
  const { left, right } = reach(slug, { ...pose, at: [0, 0] });
  const w = right - left;
  const hh = (rig.ground[1] - top) * k;
  box.style.width = `calc(var(--mm) * ${w.toFixed(2)})`;
  box.style.height = `calc(var(--mm) * ${hh.toFixed(2)})`;
  const el = puppetEl(slug, { ...pose, at: [-left, hh] });
  el.querySelectorAll('.pup__part--shadow').forEach((img) => img.remove());
  box.append(el);
  const imgs = [...el.querySelectorAll('img')];
  Promise.all(imgs.map((img) => img.decode().catch(() => {}))).then(() => box.setAttribute('data-loaded', ''));
  if (still()) return;
  box.setAttribute('data-live', '');
  const hello = () => {
    box.removeAttribute('data-hello');
    void box.offsetWidth;
    box.setAttribute('data-hello', '');
  };
  setTimeout(hello, 900);
  let last = 0;
  box.parentElement.addEventListener('pointerenter', () => {
    const now = performance.now();
    if (now - last > 4500) {
      last = now;
      hello();
    }
  });
}

render();
setupLang();
setupHandDrawn();
setupPal();
setupVideos();
document.getElementById('year').textContent = String(new Date().getFullYear());
