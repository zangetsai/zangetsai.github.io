/* ==========================================================================
   ZangetsAi — shared application logic
   - animated code-to-logo page transitions with interaction lock
   - local demo authentication (localStorage)
   - profile dropdown, subscriptions, limits and API panels
   - FAQ, contact form, reveal animations
   ========================================================================== */

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

  const REDUCED_MOTION = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const html = document.documentElement;

  /* ========================================================================
     Logo (inline copy of assets/img/logo.svg for canvas sampling)
     ======================================================================== */

  const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="outer" x1="86" y1="66" x2="430" y2="448" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#16a37a"/><stop offset="0.42" stop-color="#0a644d"/><stop offset="1" stop-color="#052f26"/>
    </linearGradient>
    <linearGradient id="core" x1="174" y1="160" x2="346" y2="356" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#1cc194"/><stop offset="0.5" stop-color="#0a7259"/><stop offset="1" stop-color="#043528"/>
    </linearGradient>
    <radialGradient id="orb" cx="0.36" cy="0.3" r="0.78">
      <stop offset="0" stop-color="#f2fffa"/><stop offset="0.24" stop-color="#86f8da"/><stop offset="0.58" stop-color="#21c198"/><stop offset="0.86" stop-color="#0c7d60"/><stop offset="1" stop-color="#064b3a"/>
    </radialGradient>
    <linearGradient id="orbit" x1="86" y1="340" x2="440" y2="170" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#23c99c"/><stop offset="0.4" stop-color="#a9f2da"/><stop offset="0.68" stop-color="#f5d993"/><stop offset="1" stop-color="#d6a03e"/>
    </linearGradient>
    <radialGradient id="goldOrb" cx="0.34" cy="0.3" r="0.82">
      <stop offset="0" stop-color="#fff8dd"/><stop offset="0.3" stop-color="#f4d57f"/><stop offset="0.68" stop-color="#d5a13b"/><stop offset="1" stop-color="#865b14"/>
    </radialGradient>
    <radialGradient id="smallTeal" cx="0.36" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#f0fffa"/><stop offset="0.38" stop-color="#8ff7dc"/><stop offset="0.78" stop-color="#25c79e"/><stop offset="1" stop-color="#0b7e61"/>
    </radialGradient>
    <mask id="ringMask">
      <rect width="512" height="512" fill="#000"/>
      <rect x="138" y="138" width="236" height="236" rx="50" transform="rotate(45 256 256)" fill="none" stroke="#fff" stroke-width="72"/>
      <rect x="-10" y="212" width="150" height="88" fill="#000"/>
      <rect x="372" y="212" width="150" height="88" fill="#000"/>
    </mask>
  </defs>
  <g mask="url(#ringMask)">
    <rect x="138" y="138" width="236" height="236" rx="50" transform="rotate(45 256 256)" fill="none" stroke="url(#outer)" stroke-width="72"/>
  </g>
  <rect x="174" y="174" width="164" height="164" rx="44" transform="rotate(45 256 256)" fill="url(#core)"/>
  <rect x="184" y="184" width="144" height="144" rx="38" transform="rotate(45 256 256)" fill="none" stroke="#5be0bd" stroke-opacity="0.22" stroke-width="2"/>
  <circle cx="256" cy="256" r="59" fill="url(#orb)"/>
  <ellipse cx="238" cy="233" rx="23" ry="14" transform="rotate(-32 238 233)" fill="#ffffff" opacity="0.3"/>
  <ellipse cx="256" cy="258" rx="212" ry="61" transform="rotate(-22 256 258)" fill="none" stroke="url(#orbit)" stroke-width="15"/>
  <ellipse cx="256" cy="258" rx="211" ry="60" transform="rotate(-22 256 258)" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2.5"/>
  <circle cx="447" cy="180" r="27" fill="url(#goldOrb)"/>
  <circle cx="447" cy="180" r="20" fill="url(#smallTeal)"/>
  <ellipse cx="440" cy="170" rx="8" ry="5" transform="rotate(-32 440 170)" fill="#ffffff" opacity="0.55"/>
</svg>`;

  /* ========================================================================
     Icons
     ======================================================================== */

  const ICONS = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m20 6-11 11-5-5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2M6.5 6.5A18 18 0 0 0 2 12s3.5 7 10 7a10.6 10.6 0 0 0 5.4-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18a9 9 0 1 1 16 0"/><path d="m12 14 4-4"/><circle cx="12" cy="14" r="1.6" fill="currentColor" stroke="none"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.8 12.2 8.2-8.2M16 7l3 3M13 10l2.5 2.5"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>',
    checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.3 2.3 4.7-4.8"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  };

  /* ========================================================================
     Password hashing helpers (demo, client-side only)
     ======================================================================== */

  function randomHex(bytes = 16) {
    const arr = new Uint8Array(bytes);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function hashPassword(password, salt) {
    const text = `${salt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
      try {
        const data = new TextEncoder().encode(text);
        const digest = await window.crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      } catch (err) {
        /* fall through to non-crypto fallback */
      }
    }
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  /* ========================================================================
     Page transition engine
     ======================================================================== */

  const T_KEY = "zangetsai:transition";
  const TIMING = { cover: 600, formStart: 600, formMs: 500, maxDelay: 140, rotateEnd: 1820, exitMs: 780 };
  const GLYPHS = ["{", "}", "<", ">", "/", ";", "=", "+", "*", "[", "]", "(", ")", "λ", "0", "1", "2", "i", "f", "x", "a", "&", "|", ":", "#", "_", "^", "~", "$", "%", "7", "9", "AI"];
  const CODE_COLORS = {
    kw: "#c7a6ff",
    fn: "#7cc4ff",
    str: "#f1d59b",
    num: "#6af2cf",
    v: "#d9ebe5",
    p: "#7f9a92",
    m: "#5c7871",
    prop: "#e9bf6d",
  };
  const CODE_TOKEN_RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b(?:const|let|var|function|return|if|else|for|of|in|while|await|async|class|new|try|catch|throw|import|export|from|typeof|instanceof|this|null|true|false|undefined|break|continue|switch|case|default|do|yield|static|get|set)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][\w$]*)(?=\s*\()|(\b[A-Za-z_$][\w$]*)(?=\s*:)|([{}()[\];,.:=+\-*\/%<>!&|?~^]+)|(\s+)|(\b[A-Za-z_$][\w$]*\b)/g;

  function tokenizeCodeLine(line) {
    const tokens = [];
    let last = 0;
    let match;
    CODE_TOKEN_RE.lastIndex = 0;
    while ((match = CODE_TOKEN_RE.exec(line))) {
      if (match.index > last) tokens.push([line.slice(last, match.index), "v"]);
      const text = match[0];
      let key = "v";
      if (match[1]) key = "str";
      else if (match[2]) key = "kw";
      else if (match[3]) key = "num";
      else if (match[4]) key = "fn";
      else if (match[5]) key = "prop";
      else if (match[6]) key = "p";
      tokens.push([text, key]);
      last = match.index + text.length;
    }
    if (last < line.length) tokens.push([line.slice(last), "v"]);
    return tokens;
  }

  // Code lines shown sweeping across the screen during the page transition.
  const CODE_SOURCE = [
    "const config = {",
    '  version: "1.0",',
    "  debug: false,",
    "  options: {",
    "    retries: 3,",
    "    timeout: 5000,",
    "    cache: true,",
    '    locale: "ru-RU"',
    "  }",
    "};",
    "const sorted = [...result].sort((a, b) => a.value - b.value);",
    'const payload = { items: sorted, meta: { count: result.length, source: "api" } };',
    "return JSON.stringify(payload);",
    "const tree = (root) => {",
    "  const traverse = (node, cb) => {",
    "    cb(node);",
    "    if (node.children) {",
    "      node.children.forEach((child) => traverse(child, cb));",
    "    }",
    "  };",
    "  traverse(root, () => {});",
    "  return root;",
    "};",
    "const filter = (arr, fn) => {",
    "  const out = [];",
    "  for (const v of arr) {",
    "    if (fn(v)) out.push(v);",
    "  }",
    "  return out;",
    "};",
    "const sum = arr => arr.reduce((a, b) => a + b, 0);",
    "const sum1 = (arr) => arr.reduce((a, b) => a + b, 0);",
    "const unique = arr => [...new Set(arr)];",
    "const sum2 = (a, b) => a + b;",
    "const sum3 = (arr) => arr.reduce((a, b) => a + b, 0);",
    "const concat = (a, b) => a.concat(b);",
    "const cat = (a, b) => a.concat(b);",
    "const result = (a, b) => a.concat(b);",
    "const fetchData = async () => {",
    '  const res = await fetch("/api/data");',
    "  const data = await res.json();",
    "  return data;",
    "};",
    "const cache = new Map();",
    "const memo = (fn) => {",
    "  const cache = new Map();",
    "  return (...args) => {",
    "    const key = JSON.stringify(args);",
    "    if (cache.has(key)) return cache.get(key);",
    "    const value = fn(...args);",
    "    cache.set(key, value);",
    "    return value;",
    "  };",
    "};",
    "const debounce = (fn, delay) => {",
    "  let timer;",
    "  return (...args) => {",
    "    clearTimeout(timer);",
    "    timer = setTimeout(() => fn(...args), delay);",
    "  };",
    "};",
    "const throttle = (fn, limit) => {",
    "  let wait = false;",
    "  return (...args) => {",
    "    if (wait) return;",
    "    fn(...args);",
    "    wait = true;",
    "    setTimeout(() => { wait = false; }, limit);",
    "  };",
    "};",
    "const formatDate = (date) => {",
    "  const d = new Date(date);",
    "  return d.toISOString().slice(0, 10);",
    "};",
    "const parseJSON = (str) => {",
    "  try { return JSON.parse(str); } catch (err) { return null; }",
    "};",
    "class EventEmitter {",
    "  constructor() { this.events = {}; }",
    "  on(name, fn) { (this.events[name] ||= []).push(fn); }",
    "  emit(name, ...args) { (this.events[name] || []).forEach((fn) => fn(...args)); }",
    "}",
    "class Node {",
    "  constructor(value) { this.value = value; this.next = null; }",
    "}",
    "const createStore = (reducer) => {",
    '  let state = reducer(undefined, { type: "@@INIT" });',
    "  const listeners = new Set();",
    "  return {",
    "    getState: () => state,",
    "    dispatch: (action) => { state = reducer(state, action); listeners.forEach((fn) => fn()); },",
    "    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }",
    "  };",
    "};",
    'const logger = { log: (...args) => console.log("[LOG]", ...args) };',
    "const sleep = (ms) => new Promise((r) => setTimeout(r, ms));",
    "const retry = async (fn, attempts = 3) => {",
    "  for (let i = 0; i < attempts; i += 1) {",
    "    try { return await fn(); } catch (err) { if (i === attempts - 1) throw err; }",
    "  }",
    "};",
    "const pipeline = (...fns) => (x) => fns.reduce((v, f) => f(v), x);",
    "const isEven = n => n % 2 === 0;",
    "const range = (start, end) => Array.from({ length: end - start }, (_, i) => start + i);",
    "const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));",
    "const flatten = arr => arr.reduce((acc, val) => acc.concat(Array.isArray(val) ? flatten(val) : val), []);",
    "const groupBy = (arr, key) => arr.reduce((acc, item) => { (acc[item[key]] ||= []).push(item); return acc; }, {});",
    "const pick = (obj, keys) => keys.reduce((acc, key) => { if (key in obj) acc[key] = obj[key]; return acc; }, {});",
    "const omit = (obj, keys) => Object.keys(obj).filter((k) => !keys.includes(k)).reduce((acc, k) => { acc[k] = obj[k]; return acc; }, {});",
    "const clone = (obj) => JSON.parse(JSON.stringify(obj));",
    "const uuid = () => crypto.randomUUID();",
    "const hash = (str) => {",
    "  let h = 0;",
    "  for (let i = 0; i < str.length; i += 1) {",
    "    h = (h << 5) - h + str.charCodeAt(i);",
    "    h |= 0;",
    "  }",
    "  return h.toString(16);",
    "};",
    "const readFile = async (path) => {",
    '  const fs = await import("fs/promises");',
    '  return fs.readFile(path, "utf8");',
    "};",
    "const writeFile = async (path, data) => {",
    '  const fs = await import("fs/promises");',
    "  return fs.writeFile(path, data);",
    "};",
  ];
  const CODE_LINES = CODE_SOURCE.map(tokenizeCodeLine);


  let samplesPromise = null;
  let transitioning = false;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildFallbackSamples() {
    const pts = [];
    const push = (x, y, r, g, b) => pts.push({ x, y, r, g, b });
    for (let band = 0; band < 2; band += 1) {
      const thick = band === 0 ? 0 : 0.17;
      for (let i = 0; i < 2600; i += 1) {
        const angle = (i / 2600) * Math.PI * 2;
        const radius = 0.6 + (Math.random() - 0.5) * 0.17;
        const x = 0.5 + Math.sign(Math.cos(angle)) * Math.pow(Math.abs(Math.cos(angle)), 0.75) * radius * 0.5;
        const y = 0.5 + Math.sign(Math.sin(angle)) * Math.pow(Math.abs(Math.sin(angle)), 0.75) * radius * 0.5;
        if (Math.abs(x - 0.5) < 0.16 && y > 0.38 && y < 0.62) continue;
        push(x, y, 20 + thick * 20, 110, 88);
      }
    }
    for (let i = 0; i < 3600; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.16;
      push(0.5 + Math.cos(angle) * radius, 0.5 + Math.sin(angle) * radius, 70, 225, 190);
    }
    return pts;
  }

  function prepareSamples() {
    if (samplesPromise) return samplesPromise;
    samplesPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const S = 320;
          const canvas = document.createElement("canvas");
          canvas.width = S;
          canvas.height = S;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, S, S);
          const data = ctx.getImageData(0, 0, S, S).data;
          const pts = [];
          for (let y = 0; y < S; y += 2) {
            for (let x = 0; x < S; x += 2) {
              const idx = (y * S + x) * 4;
              if (data[idx + 3] > 150) {
                pts.push({ x: (x + 0.5) / S, y: (y + 0.5) / S, r: data[idx], g: data[idx + 1], b: data[idx + 2] });
              }
            }
          }
          if (pts.length < 200) {
            resolve(buildFallbackSamples());
            return;
          }
          const rnd = mulberry32(9374821);
          for (let i = pts.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rnd() * (i + 1));
            [pts[i], pts[j]] = [pts[j], pts[i]];
          }
          resolve(pts);
        } catch (err) {
          resolve(buildFallbackSamples());
        }
      };
      img.onerror = () => resolve(buildFallbackSamples());
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`;
    });
    return samplesPromise;
  }

  function lockPage() {
    html.classList.add("is-navigating");
    const shell = $("#app-shell");
    if (shell) {
      shell.setAttribute("inert", "");
      shell.setAttribute("aria-hidden", "true");
    }
    document.dispatchEvent(new CustomEvent("zangets:lock"));
  }

  function unlockPage() {
    html.classList.remove("is-navigating");
    const shell = $("#app-shell");
    if (shell) {
      shell.removeAttribute("inert");
      shell.removeAttribute("aria-hidden");
    }
  }

  ["click", "mousedown", "mouseup", "pointerdown", "touchstart", "keydown", "wheel", "contextmenu"].forEach((eventName) => {
    window.addEventListener(
      eventName,
      (event) => {
        if (!html.classList.contains("is-navigating")) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
      },
      { capture: true, passive: false }
    );
  });

  function createOverlay() {
    const overlay = document.createElement("div");
    overlay.className = "transition-overlay";
    overlay.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    overlay.appendChild(canvas);
    document.body.appendChild(overlay);

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { overlay, canvas, ctx, w, h };
  }

  function paintBackdrop(ctx, w, h) {
    // Transparent overlay: clear the frame so the page underneath stays visible.
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
  }

  function buildCodeRows(ctx, w, h) {
    const compact = w < 640;
    const rowHeight = compact ? 23 : 27;
    const fontSize = compact ? 10.5 : 12;
    ctx.font = `500 ${fontSize}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const rows = [];
    const count = Math.ceil(h / rowHeight) + 2;
    const spaceWidth = ctx.measureText(" ").width;
    for (let i = 0; i < count; i += 1) {
      const tokens = [];
      let x = Math.floor(Math.random() * 5) * 2 * spaceWidth;
      const start = Math.floor(Math.random() * CODE_LINES.length);
      let guard = 0;
      while (x < w + 260 && guard < 120) {
        const line = CODE_LINES[(start + guard) % CODE_LINES.length];
        for (const [text, colorKey] of line) {
          tokens.push({ text, color: CODE_COLORS[colorKey] || CODE_COLORS.v, x });
          x += ctx.measureText(text).width;
        }
        x += spaceWidth * 3;
        guard += 1;
      }
      rows.push({
        y: i * rowHeight + rowHeight * 0.72,
        delay: (i / count) * TIMING.cover * 0.52 + Math.random() * 30,
        jitter: Math.random() * w * 0.12,
        tokens,
      });
    }
    return { rows, rowHeight, fontSize };
  }

  function getLogoLayout(w, h) {
    const compact = w < 640;
    const logoSize = Math.min(w, h) * (compact ? 0.78 : 0.64);
    return { logoSize, cx: w / 2, cy: h / 2 - h * 0.01, fontSize: clamp(logoSize / 34, 9, 16) };
  }

  function buildParticles(samples, w, h) {
    const { logoSize, cx, cy } = getLogoLayout(w, h);
    const count = Math.round(clamp(logoSize * 3.1, 700, 1450));
    const chosen = samples.slice(0, Math.min(count, samples.length));
    const rnd = Math.random;
    return chosen.map((s) => {
      const rr = Math.min(255, Math.round(s.r * 1.1 + 34));
      const gg = Math.min(255, Math.round(s.g * 1.15 + 42));
      const bb = Math.min(255, Math.round(s.b * 1.05 + 30));
      const colorInt = (rr << 16) | (gg << 8) | bb;
      const glyphIndex = Math.floor(rnd() * GLYPHS.length);
      return {
        nx: s.x,
        ny: s.y,
        colorInt,
        colorHex: `#${colorInt.toString(16).padStart(6, "0")}`,
        glyphIndex,
        glyph: GLYPHS[glyphIndex],
        startX: rnd() * w,
        startY: rnd() * h,
        delay: rnd() * TIMING.maxDelay,
        logoSize,
        cx,
        cy,
      };
    });
  }

  function drawRows(ctx, rowData, t, w) {
    const { rows, fontSize } = rowData;
    const fade = 1 - clamp((t - TIMING.formStart) / 300);
    if (fade <= 0) return;
    ctx.font = `500 ${fontSize}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    for (const row of rows) {
      const p = clamp((t - row.delay) / 280);
      if (p <= 0) continue;
      const eased = easeOutCubic(p);
      const alpha = Math.min(1, p * 1.6) * fade;
      const offset = (1 - eased) * (w * 0.16 + row.jitter);
      ctx.globalAlpha = alpha * 0.92;
      for (const token of row.tokens) {
        ctx.fillStyle = token.color;
        ctx.fillText(token.text, token.x + offset, row.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGlyphParticles(ctx, particles, t, w, h) {
    const start = TIMING.formStart;
    const rotProgress = clamp((t - start) / (TIMING.rotateEnd - start));
    // Spin around the vertical axis so the logo turns horizontally, like a coin.
    const spin = Math.PI * 2 * easeInOutSine(rotProgress);
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);
    const first = particles[0];
    if (!first) return;
    const { logoSize, cx, cy, fontSize } = getLogoLayout(w, h);

    paintBackdrop(ctx, w, h);

    ctx.font = `700 ${fontSize}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const p of particles) {
      const local = clamp((t - start - p.delay) / TIMING.formMs);
      if (local <= 0) continue;
      const eased = easeInOutCubic(local);
      const dx = (p.nx - 0.5) * logoSize;
      const dy = (p.ny - 0.5) * logoSize;
      const sx = p.startX - cx;
      const sy = p.startY - cy;
      // Horizontal 3D turn: the x axis compresses while depth shifts the silhouette.
      const targetX = cx + dx * cos;
      const targetY = cy + dy + dx * sin * 0.12;
      const startX = cx + sx * cos;
      const startY = cy + sy + sx * sin * 0.12;
      const x = startX + (targetX - startX) * eased;
      const y = startY + (targetY - startY) * eased;
      const facing = 0.4 + 0.6 * Math.abs(cos);
      ctx.globalAlpha = Math.min(1, local * 2.8) * facing;
      ctx.fillStyle = p.colorHex;
      ctx.fillText(p.glyph, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function saveTransitionPayload(targetUrl, particles) {
    const payload = {
      to: targetUrl,
      t: Date.now(),
      g: GLYPHS,
      p: particles.map((p) => [
        Math.round(p.nx * 1000),
        Math.round(p.ny * 1000),
        p.colorInt,
        p.glyphIndex,
      ]),
    };
    try {
      sessionStorage.setItem(T_KEY, JSON.stringify(payload));
    } catch (err) {
      /* storage may be unavailable — navigation will simply be direct */
    }
  }

  async function startTransition(targetUrl) {
    if (transitioning) return;
    transitioning = true;
    closeTransientUI();
    closeAllModals();
    lockPage();

    if (REDUCED_MOTION) {
      const { overlay, ctx, w, h } = createOverlay();
      paintBackdrop(ctx, w, h);
      try {
        sessionStorage.setItem(T_KEY, JSON.stringify({ to: targetUrl, t: Date.now(), reduced: true }));
      } catch (err) {
        /* ignore */
      }
      try {
        await overlay.animate([{ opacity: 0.7 }, { opacity: 1 }], { duration: 180, fill: "forwards" }).finished;
      } catch (err) {
        /* ignore */
      }
      window.location.href = targetUrl;
      return;
    }

    const { overlay, ctx, w, h } = createOverlay();
    try {
      overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease", fill: "backwards" });
    } catch (err) {
      /* ignore */
    }

    const samples = (await prepareSamples()) || buildFallbackSamples();
    const particles = buildParticles(samples, w, h);
    const rowData = buildCodeRows(ctx, w, h);
    const startTime = performance.now();

    return new Promise(() => {
      const frame = (now) => {
        const t = now - startTime;
        paintBackdrop(ctx, w, h);
        if (t < TIMING.formStart + 320) {
          drawRows(ctx, rowData, t, w);
        }
        if (t >= TIMING.formStart) {
          drawGlyphParticles(ctx, particles, t, w, h);
        }
        if (t >= TIMING.rotateEnd) {
          saveTransitionPayload(targetUrl, particles);
          window.location.href = targetUrl;
          return;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  function normalizeUrl(url) {
    const u = new URL(url, window.location.href);
    u.hash = "";
    return u.href;
  }

  function drawArrivalCanvas(ctx, w, h, payload) {
    paintBackdrop(ctx, w, h);
    const particles = payload.p || [];
    if (!particles.length) return;
    const { logoSize, cx, cy, fontSize } = getLogoLayout(w, h);
    const glyphs = Array.isArray(payload.g) ? payload.g : GLYPHS;
    ctx.font = `700 ${fontSize}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = 1;
    for (const item of particles) {
      const [px, py, colorInt, glyphIndex] = item;
      const x = cx + (px / 1000 - 0.5) * logoSize;
      const y = cy + (py / 1000 - 0.5) * logoSize;
      ctx.fillStyle = `#${(colorInt >>> 0).toString(16).padStart(6, "0")}`;
      ctx.fillText(glyphs[glyphIndex] || "•", x, y);
    }
  }

  function readArrivalPayload() {
    let raw = null;
    try {
      raw = sessionStorage.getItem(T_KEY);
    } catch (err) {
      return null;
    }
    if (!raw) return null;
    try {
      sessionStorage.removeItem(T_KEY);
    } catch (err) {
      /* ignore */
    }
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return null;
    }
    if (!data || typeof data !== "object" || typeof data.to !== "string") return null;
    if (Date.now() - Number(data.t || 0) > 9000) return null;
    if (normalizeUrl(data.to) !== normalizeUrl(window.location.href)) return null;
    return data;
  }

  function initArrival() {
    const payload = readArrivalPayload();
    if (!payload) {
      html.classList.remove("is-arriving");
      return;
    }

    transitioning = true;
    lockPage();

    const finish = () => {
      unlockPage();
      transitioning = false;
    };

    if (REDUCED_MOTION || payload.reduced) {
      const { overlay, ctx, w, h } = createOverlay();
      paintBackdrop(ctx, w, h);
      requestAnimationFrame(() => {
        html.classList.remove("is-arriving");
        try {
          const anim = overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" });
          const done = () => {
            overlay.remove();
            finish();
          };
          anim.finished.then(done).catch(done);
          setTimeout(done, 400);
        } catch (err) {
          overlay.remove();
          finish();
        }
      });
      return;
    }

    const { overlay, ctx, w, h } = createOverlay();
    drawArrivalCanvas(ctx, w, h, payload);
    // Make sure the finished frame is painted before revealing the shell underneath.
    requestAnimationFrame(() => {
      html.classList.remove("is-arriving");
      requestAnimationFrame(() => {
        overlay.style.setProperty("--exit-ms", `${TIMING.exitMs}ms`);
        overlay.classList.add("is-exiting");
        window.setTimeout(() => {
          overlay.remove();
          finish();
        }, TIMING.exitMs + 80);
      });
    });
  }

  /* ========================================================================
     Local storage helpers / auth store
     ======================================================================== */

  const USERS_KEY = "zangetsai:users";
  const SESSION_KEY = "zangetsai:session";
  const MESSAGES_KEY = "zangetsai:messages";

  /* ========================================================================
     Cloudflare API mode (optional; falls back to localStorage when offline)
     ======================================================================== */

  const API_TOKEN_KEY = "zangetsai:token";
  const RAW_API_BASE = typeof window.ZANGETSAI_API_BASE === "string" ? window.ZANGETSAI_API_BASE.trim().replace(/\/+$/, "") : "";
  const IS_LOCAL_PAGE = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  // Published pages use the Worker URL from config.js. For local previews, add `?api` to the URL
  // to use a running `wrangler dev` instance (http://127.0.0.1:8787) instead of localStorage.
  const ENABLE_LOCAL_API = new URLSearchParams(location.search).has("api");
  const API_BASE = RAW_API_BASE || (IS_LOCAL_PAGE && ENABLE_LOCAL_API ? "http://127.0.0.1:8787" : "");
  let apiMode = false;
  let apiProbe = null;
  let serverUser = null;

  function readApiToken() {
    try {
      return localStorage.getItem(API_TOKEN_KEY) || "";
    } catch (err) {
      return "";
    }
  }

  function writeApiToken(token) {
    try {
      if (token) localStorage.setItem(API_TOKEN_KEY, token);
      else localStorage.removeItem(API_TOKEN_KEY);
    } catch (err) {
      /* ignore */
    }
  }

  function detectApi() {
    if (!API_BASE) return Promise.resolve(false);
    if (!apiProbe) {
      apiProbe = (async () => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3000);
        try {
          const res = await fetch(`${API_BASE}/api/health`, { signal: controller.signal, cache: "no-store" });
          if (!res.ok) return false;
          const data = await res.json();
          apiMode = Boolean(data && data.ok && data.service === "zangetsai-api");
        } catch (err) {
          apiMode = false;
        } finally {
          window.clearTimeout(timer);
        }
        return apiMode;
      })();
    }
    return apiProbe;
  }

  async function apiRequest(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const token = readApiToken();
    if (token && options.auth !== false && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
      });
    } catch (err) {
      const networkError = new Error("Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте ещё раз.");
      networkError.network = true;
      throw networkError;
    }
    let data = null;
    try {
      data = await res.json();
    } catch (err) {
      data = null;
    }
    if (!res.ok) {
      const apiError = new Error((data && data.error) || "Ошибка сервера. Попробуйте ещё раз.");
      apiError.status = res.status;
      throw apiError;
    }
    return data;
  }

  async function restoreServerSession() {
    if (!readApiToken()) {
      serverUser = null;
      updateAuthUI();
      return;
    }
    try {
      const data = await apiRequest("/api/auth/me");
      serverUser = data && data.user ? data.user : null;
    } catch (err) {
      if (err && err.status === 401) writeApiToken("");
      serverUser = null;
    }
    updateAuthUI();
  }

  async function initApiMode() {
    const enabled = await detectApi();
    if (!enabled) return;
    await restoreServerSession();
  }

  function handleSessionExpired() {
    writeApiToken("");
    serverUser = null;
    closeAllModals();
    updateAuthUI();
    toast("Сессия истекла. Войдите снова.", "error");
  }

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function getUsers() {
    const users = readStorage(USERS_KEY, []);
    return Array.isArray(users) ? users : [];
  }

  function saveUsers(users) {
    return writeStorage(USERS_KEY, users);
  }

  function getSession() {
    const session = readStorage(SESSION_KEY, null);
    if (!session || typeof session.userId !== "string") return null;
    return session;
  }

  function setSession(userId) {
    writeStorage(SESSION_KEY, { userId, loggedInAt: Date.now() });
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (err) {
      /* ignore */
    }
  }

  function getSessionUser() {
    if (apiMode) return serverUser;
    const session = getSession();
    if (!session) return null;
    const user = getUsers().find((u) => u.id === session.userId);
    return user || null;
  }

  function updateUser(id, patch) {
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    users[idx] = { ...users[idx], ...patch };
    saveUsers(users);
    return users[idx];
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function initialsOf(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "U";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  const PLANS = {
    free: {
      name: "Free",
      price: "0 ₽",
      period: "навсегда",
      desc: "Для знакомства с платформой и личных экспериментов.",
      limits: { requests: 200, tokens: 500000, images: 20 },
      features: ["200 запросов в месяц", "500 000 токенов", "20 изображений", "Доступ к базовым моделям", "Поддержка в чате"],
    },
    pro: {
      name: "Pro",
      price: "990 ₽",
      period: "/ мес",
      desc: "Для разработчиков и небольших команд.",
      limits: { requests: 10000, tokens: 20000000, images: 1000 },
      features: ["10 000 запросов в месяц", "20 000 000 токенов", "1 000 изображений", "Все модели, включая GPT-6.3 Astra", "Приоритетная очередь", "Email-поддержка 24/7"],
    },
    ultra: {
      name: "Ultra",
      price: "2 490 ₽",
      period: "/ мес",
      desc: "Максимальные лимиты и приоритетная поддержка.",
      limits: { requests: 100000, tokens: 200000000, images: 10000 },
      features: ["100 000 запросов в месяц", "200 000 000 токенов", "10 000 изображений", "Все модели и ранний доступ", "Выделенные мощности", "Персональный менеджер"],
    },
  };

  function normalizeUser(user) {
    const plan = PLANS[user.plan] ? user.plan : "free";
    const usage = user.usage && typeof user.usage === "object" ? user.usage : {};
    return {
      ...user,
      plan,
      usage: {
        requests: Number.isFinite(usage.requests) ? usage.requests : 34,
        tokens: Number.isFinite(usage.tokens) ? usage.tokens : 68400,
        images: Number.isFinite(usage.images) ? usage.images : 3,
      },
    };
  }

  function generateApiKey() {
    return `zg_live_${randomHex(20)}`;
  }

  function formatNumber(value) {
    return Math.round(value).toLocaleString("ru-RU");
  }

  /* ========================================================================
     UI state
     ======================================================================== */

  let authModal = null;
  let dashboardModal = null;
  let toastRegion = null;
  let lastFocusedElement = null;
  let currentDashboardView = "subscriptions";
  let apiRevealed = false;

  function toast(message, type = "success") {
    if (!toastRegion) return;
    const item = document.createElement("div");
    item.className = `toast${type === "error" ? " toast--error" : ""}`;
    item.innerHTML = `${type === "error" ? ICONS.alert : ICONS.checkCircle}<span>${escapeHtml(message)}</span>`;
    toastRegion.appendChild(item);
    window.setTimeout(() => {
      item.classList.add("is-leaving");
      window.setTimeout(() => item.remove(), 280);
    }, 3400);
  }

  function getFocusableElements(root) {
    if (!root) return [];
    return $$(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      root
    ).filter((el) => !el.closest("[hidden]") && el.getClientRects().length > 0);
  }

  function syncModalShellState() {
    const shell = $("#app-shell");
    if (!shell) return;
    const anyOpen = Boolean((authModal && !authModal.hidden) || (dashboardModal && !dashboardModal.hidden));
    if (anyOpen) {
      shell.setAttribute("inert", "");
      shell.setAttribute("aria-hidden", "true");
    } else if (!html.classList.contains("is-navigating")) {
      shell.removeAttribute("inert");
      shell.removeAttribute("aria-hidden");
    }
  }

  function showModal(modal, preferredFocusSelector, restoreFocusEl) {
    if (!modal) return;
    if (!modal.hidden) return;
    lastFocusedElement = restoreFocusEl instanceof HTMLElement ? restoreFocusEl : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modal.hidden = false;
    html.classList.add("has-modal");
    const preferred = preferredFocusSelector ? modal.querySelector(preferredFocusSelector) : null;
    const focusables = getFocusableElements(modal);
    const focusable = preferred && preferred.getClientRects().length > 0 ? preferred : focusables[0];
    if (focusable) {
      try {
        focusable.focus({ preventScroll: true });
      } catch (err) {
        focusable.focus();
      }
    }
    // Lock the page behind the dialog only after focus has moved into it.
    syncModalShellState();
    if (focusable && document.activeElement !== focusable) {
      window.setTimeout(() => {
        if (!modal.hidden && document.activeElement !== focusable) {
          try {
            focusable.focus({ preventScroll: true });
          } catch (err) {
            focusable.focus();
          }
        }
      }, 60);
    }
  }

  function closeModal(modal) {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (($("#auth-modal")?.hidden ?? true) && ($("#dashboard-modal")?.hidden ?? true)) {
      html.classList.remove("has-modal");
    }
    syncModalShellState();
    if (lastFocusedElement && document.contains(lastFocusedElement)) {
      try {
        lastFocusedElement.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
  }

  function closeAllModals() {
    if (authModal) closeModal(authModal);
    if (dashboardModal) closeModal(dashboardModal);
  }

  /* ========================================================================
     Auth UI
     ======================================================================== */

  function renderAvatarContent(user) {
    if (user) return escapeHtml(initialsOf(user.name));
    return ICONS.user;
  }

  function updateAuthUI() {
    const user = getSessionUser();
    const btn = $("#profile-btn");
    const avatar = $("#profile-avatar");
    const label = $("#profile-label");
    const menu = $("#profile-menu");
    if (!btn || !avatar || !label || !menu) return;

    if (user) {
      btn.classList.add("is-logged-in");
      avatar.innerHTML = renderAvatarContent(user);
      label.textContent = "Профиль";
      btn.setAttribute("aria-label", `Профиль — ${user.name}`);
      btn.setAttribute("aria-haspopup", "true");
      if (!menu.hidden) renderProfileMenu(user);
    } else {
      btn.classList.remove("is-logged-in");
      avatar.innerHTML = ICONS.user;
      label.textContent = "Профиль";
      btn.setAttribute("aria-label", "Профиль — войти или зарегистрироваться");
      btn.setAttribute("aria-expanded", "false");
      menu.hidden = true;
      menu.innerHTML = "";
    }
  }

  function renderProfileMenu(user) {
    const menu = $("#profile-menu");
    if (!menu) return;
    menu.innerHTML = `
      <div class="profile-user">
        <span class="user-avatar" aria-hidden="true">${renderAvatarContent(user)}</span>
        <div class="profile-user-info">
          <div class="profile-user-name">${escapeHtml(user.name)}</div>
          <div class="profile-user-email">${escapeHtml(user.email)}</div>
        </div>
      </div>
      <div class="profile-actions" role="menu" aria-label="Меню профиля">
        <button type="button" class="profile-action" role="menuitem" data-profile-action="subscriptions">
          ${ICONS.card}<span>Мои подписки</span>
        </button>
        <button type="button" class="profile-action" role="menuitem" data-profile-action="limits">
          ${ICONS.gauge}<span>Лимиты</span>
        </button>
        <button type="button" class="profile-action" role="menuitem" data-profile-action="api">
          ${ICONS.key}<span>Api</span>
        </button>
        <div class="profile-divider" role="separator"></div>
        <button type="button" class="profile-action profile-action--logout" role="menuitem" data-profile-action="logout">
          ${ICONS.logout}<span>Выйти</span>
        </button>
      </div>
    `;
  }

  function closeProfileMenu() {
    const menu = $("#profile-menu");
    const btn = $("#profile-btn");
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function toggleProfileMenu(force) {
    const user = getSessionUser();
    const menu = $("#profile-menu");
    const btn = $("#profile-btn");
    if (!user) {
      closeProfileMenu();
      openAuth("login");
      return;
    }
    if (!menu || !btn) return;
    const shouldOpen = typeof force === "boolean" ? force : menu.hidden;
    if (shouldOpen) {
      const nav = $("#main-nav");
      const toggle = $("#nav-toggle");
      if (nav && toggle) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Открыть меню");
      }
      renderProfileMenu(user);
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    } else {
      closeProfileMenu();
    }
  }

  function closeTransientUI() {
    closeProfileMenu();
    const nav = $("#main-nav");
    const toggle = $("#nav-toggle");
    if (nav) nav.classList.remove("is-open");
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Открыть меню");
    }
  }

  function setAuthTab(mode) {
    const isRegister = mode === "register";
    $$(".auth-tab").forEach((tab) => {
      const active = tab.dataset.authTab === (isRegister ? "register" : "login");
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });
    const loginForm = $("#login-form");
    const registerForm = $("#register-form");
    if (loginForm) loginForm.hidden = isRegister;
    if (registerForm) registerForm.hidden = !isRegister;
    const title = $("#auth-title");
    const subtitle = $("#auth-subtitle");
    if (title) title.textContent = isRegister ? "Создайте аккаунт" : "Вход в аккаунт";
    if (subtitle) {
      subtitle.textContent = isRegister
        ? "Зарегистрируйтесь, чтобы получить доступ к личному кабинету ZangetsAi."
        : "Войдите, чтобы управлять подпиской, лимитами и API-ключами.";
    }
    clearFormErrors(isRegister ? registerForm : loginForm);
    const alert = $("#register-alert") || $("#login-alert");
    if (alert) alert.hidden = true;
  }

  function openAuth(mode = "login") {
    if (!authModal) return;
    closeProfileMenu();
    setAuthTab(mode);
    showModal(authModal, mode === "register" ? "#register-name" : "#login-email");
  }

  function setFieldError(input, message) {
    if (!input) return;
    const field = input.closest(".field");
    if (!field) return;
    field.classList.toggle("has-error", Boolean(message));
    const error = field.querySelector(".field-error");
    if (error) error.textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function clearFormErrors(form) {
    if (!form) return;
    $$(".field", form).forEach((field) => {
      field.classList.remove("has-error");
      const error = field.querySelector(".field-error");
      if (error) error.textContent = "";
    });
    $$("input", form).forEach((input) => input.removeAttribute("aria-invalid"));
    const alert = $(".form-alert", form);
    if (alert) {
      alert.hidden = true;
      alert.textContent = "";
    }
  }

  function showFormAlert(form, message) {
    const alert = $(".form-alert", form);
    if (!alert) return;
    alert.textContent = message;
    alert.hidden = false;
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormErrors(form);
    const emailInput = $("#login-email");
    const passwordInput = $("#login-password");
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    let valid = true;

    if (!email) {
      setFieldError(emailInput, "Введите email.");
      valid = false;
    } else if (!EMAIL_RE.test(email)) {
      setFieldError(emailInput, "Введите корректный email.");
      valid = false;
    }
    if (!password) {
      setFieldError(passwordInput, "Введите пароль.");
      valid = false;
    }
    if (!valid) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      await detectApi();
      if (apiMode) {
        try {
          const data = await apiRequest("/api/auth/login", { method: "POST", body: { email, password }, auth: false });
          writeApiToken(data.token);
          serverUser = data.user;
          updateAuthUI();
          closeModal(authModal);
          form.reset();
          toast(`С возвращением, ${data.user.name}!`);
        } catch (err) {
          showFormAlert(form, err.message || "Неверный email или пароль. Проверьте данные и попробуйте снова.");
          passwordInput.select();
        }
        return;
      }
      const user = getUsers().find((u) => String(u.email || "").toLowerCase() === email);
      let ok = false;
      if (user && user.salt && user.passwordHash) {
        const hash = await hashPassword(password, user.salt);
        ok = hash === user.passwordHash;
      }
      if (!ok) {
        showFormAlert(form, "Неверный email или пароль. Проверьте данные и попробуйте снова.");
        passwordInput.select();
        return;
      }
      setSession(user.id);
      updateAuthUI();
      closeModal(authModal);
      form.reset();
      toast(`С возвращением, ${user.name}!`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleRegisterSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormErrors(form);
    const nameInput = $("#register-name");
    const emailInput = $("#register-email");
    const passwordInput = $("#register-password");
    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    await detectApi();
    let valid = true;

    if (name.length < 2) {
      setFieldError(nameInput, "Введите имя (минимум 2 символа).");
      valid = false;
    }
    if (!email) {
      setFieldError(emailInput, "Введите email.");
      valid = false;
    } else if (!EMAIL_RE.test(email)) {
      setFieldError(emailInput, "Введите корректный email.");
      valid = false;
    } else if (!apiMode && getUsers().some((u) => String(u.email || "").toLowerCase() === email)) {
      setFieldError(emailInput, "Аккаунт с таким email уже существует. Попробуйте войти.");
      valid = false;
    }
    if (!password) {
      setFieldError(passwordInput, "Придумайте пароль.");
      valid = false;
    } else if (password.length < 6) {
      setFieldError(passwordInput, "Пароль должен содержать минимум 6 символов.");
      valid = false;
    }
    if (!valid) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Создаём аккаунт…";
    }
    try {
      if (apiMode) {
        try {
          const data = await apiRequest("/api/auth/register", { method: "POST", body: { name, email, password }, auth: false });
          writeApiToken(data.token);
          serverUser = data.user;
          updateAuthUI();
          closeModal(authModal);
          form.reset();
          toast(`Аккаунт создан. Добро пожаловать, ${data.user.name}!`);
        } catch (err) {
          if (err.status === 409) setFieldError(emailInput, err.message);
          else showFormAlert(form, err.message || "Не удалось создать аккаунт. Попробуйте ещё раз.");
        }
        return;
      }
      const salt = randomHex(16);
      const passwordHash = await hashPassword(password, salt);
      const users = getUsers();
      // Re-check in case of changes while hash was being computed.
      if (users.some((u) => String(u.email || "").toLowerCase() === email)) {
        setFieldError(emailInput, "Аккаунт с таким email уже существует. Попробуйте войти.");
        return;
      }
      const user = {
        id: `u_${Date.now().toString(36)}_${randomHex(4)}`,
        name,
        email,
        salt,
        passwordHash,
        createdAt: Date.now(),
        plan: "free",
        apiKey: null,
        usage: { requests: 34, tokens: 68400, images: 3 },
      };
      users.push(user);
      if (!saveUsers(users)) {
        showFormAlert(form, "Не удалось сохранить аккаунт: хранилище браузера недоступно.");
        return;
      }
      setSession(user.id);
      updateAuthUI();
      closeModal(authModal);
      form.reset();
      toast(`Аккаунт создан. Добро пожаловать, ${name}!`);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Создать аккаунт";
      }
    }
  }

  async function handleLogout() {
    if (apiMode) {
      try {
        await apiRequest("/api/auth/logout", { method: "POST", body: {} });
      } catch (err) {
        /* clear the local session even if the server is unreachable */
      }
      writeApiToken("");
      serverUser = null;
    } else {
      clearSession();
    }
    closeProfileMenu();
    closeAllModals();
    updateAuthUI();
    toast("Вы вышли из аккаунта.");
  }

  /* ========================================================================
     Dashboard modal (subscriptions / limits / api)
     ======================================================================== */

  function dashboardUserHeader(user) {
    const plan = PLANS[user.plan];
    return `
      <div class="dash-user">
        <span class="user-avatar" aria-hidden="true">${renderAvatarContent(user)}</span>
        <div>
          <strong>${escapeHtml(user.name)}</strong>
          <span>${escapeHtml(user.email)}</span>
        </div>
        <span class="dash-plan-badge">${escapeHtml(plan.name)}</span>
      </div>
    `;
  }

  function renderSubscriptionsView(user) {
    const userPlan = normalizeUser(user).plan;
    const cards = Object.entries(PLANS)
      .map(([key, plan]) => {
        const current = key === userPlan;
        return `
          <div class="plan-option${current ? " is-current" : ""}">
            <div class="plan-option-head">
              <span class="plan-option-name">${escapeHtml(plan.name)}</span>
              ${current ? '<span class="dash-plan-badge">Текущий</span>' : ""}
            </div>
            <div class="plan-option-price">${escapeHtml(plan.price)} <small>${escapeHtml(plan.period)}</small></div>
            <p class="plan-option-desc">${escapeHtml(plan.desc)}</p>
            <button type="button" class="btn ${current ? "btn-ghost" : "btn-primary"}" data-dashboard-action="set-plan" data-plan="${key}" ${current ? "disabled" : ""}>${current ? "Активен" : "Перейти"}</button>
          </div>
        `;
      })
      .join("");

    return `
      ${dashboardUserHeader(user)}
      <div class="plan-grid">${cards}</div>
      <p class="dash-note">${apiMode ? "Тариф переключается сразу и сохраняется в вашем аккаунте. Оплата в демо-режиме не взимается." : "Демо-режим: смена тарифа происходит локально в браузере, оплата не взимается."}</p>
    `;
  }

  function renderLimitsView(user) {
    const normalized = normalizeUser(user);
    const plan = PLANS[normalized.plan];
    const usage = normalized.usage;
    const items = [
      { key: "requests", label: "Запросы к моделям", used: usage.requests, limit: plan.limits.requests },
      { key: "tokens", label: "Токены", used: usage.tokens, limit: plan.limits.tokens },
      { key: "images", label: "Генерация изображений", used: usage.images, limit: plan.limits.images },
    ];
    const rows = items
      .map((item) => {
        const percent = clamp((item.used / item.limit) * 100, 0, 100);
        const stateClass = percent >= 95 ? " is-danger" : percent >= 75 ? " is-warn" : "";
        return `
          <div class="usage-item${stateClass}">
            <div class="usage-item-head">
              <span>${escapeHtml(item.label)}</span>
              <strong>${formatNumber(item.used)} / ${formatNumber(item.limit)}</strong>
            </div>
            <div class="usage-bar" role="progressbar" aria-label="${escapeHtml(item.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}">
              <i style="width: ${percent.toFixed(1)}%"></i>
            </div>
          </div>
        `;
      })
      .join("");
    const nextReset = new Date();
    nextReset.setMonth(nextReset.getMonth() + 1, 1);
    return `
      ${dashboardUserHeader(user)}
      <div class="usage-list">${rows}</div>
      <div class="usage-reset">
        <span>Тариф ${escapeHtml(plan.name)}</span>
        <span>Лимиты обновятся ${nextReset.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}</span>
      </div>
    `;
  }

  function renderApiView(user) {
    let key = user.apiKey;
    if (!key) {
      key = generateApiKey();
      if (!apiMode) updateUser(user.id, { apiKey: key });
    }
    const masked = `${key.slice(0, 8)}${"•".repeat(20)}`;
    const shown = apiRevealed ? key : masked;
    const snippetKey = apiRevealed ? key : "ВАШ_API_КЛЮЧ";
    const apiNote = apiMode
      ? "Никому не показывайте ключ. Он хранится на сервере ZangetsAi (Cloudflare D1)."
      : "Никому не показывайте ключ. В демо-версии он хранится только в вашем браузере (localStorage).";
    return `
      ${dashboardUserHeader(user)}
      <div class="field">
        <label for="api-key-value">Ваш API-ключ</label>
        <div class="api-key-box">
          <code class="api-key-value" id="api-key-value">${escapeHtml(shown)}</code>
          <button type="button" class="icon-btn" data-dashboard-action="toggle-key" aria-label="${apiRevealed ? "Скрыть ключ" : "Показать ключ"}" title="${apiRevealed ? "Скрыть" : "Показать"}">${apiRevealed ? ICONS.eyeOff : ICONS.eye}</button>
          <button type="button" class="icon-btn" data-dashboard-action="copy-key" aria-label="Скопировать ключ" title="Скопировать">${ICONS.copy}</button>
        </div>
      </div>
      <div class="api-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-dashboard-action="regen-key">${ICONS.refresh}<span>Перегенерировать ключ</span></button>
        <button type="button" class="btn btn-primary btn-sm" data-dashboard-action="copy-key">${ICONS.copy}<span>Скопировать</span></button>
      </div>
      <div class="api-snippet">
        <div class="api-snippet-head"><span>JavaScript</span><span>ZangetsAi SDK</span></div>
        <pre><code>import { ZangetsAI } from "@zangetsai/sdk";

const ai = new ZangetsAI({
  apiKey: "${escapeHtml(snippetKey)}"
});

const reply = await ai.chat({
  model: "gpt-6.3-astra",
  message: "Привет, Zangets!"
});</code></pre>
      </div>
      <div class="api-warning">${ICONS.alert}<span>${apiNote}</span></div>
    `;
  }

  function openDashboard(view = "subscriptions") {
    const user = getSessionUser();
    if (!user) {
      openAuth("login");
      return;
    }
    if (!dashboardModal) return;
    currentDashboardView = ["subscriptions", "limits", "api"].includes(view) ? view : "subscriptions";
    apiRevealed = false;
    const titles = {
      subscriptions: ["Мои подписки", "Выберите тариф, который подходит вашим задачам."],
      limits: ["Лимиты", "Следите за использованием ресурсов в текущем периоде."],
      api: ["API", "Ключ для интеграции ZangetsAi с вашими приложениями."],
    };
    const [title, subtitle] = titles[currentDashboardView];
    const titleEl = $("#dashboard-title");
    const subtitleEl = $("#dashboard-subtitle");
    const bodyEl = $("#dashboard-body");
    if (titleEl) titleEl.textContent = title;
    if (subtitleEl) subtitleEl.textContent = subtitle;
    if (bodyEl) {
      const freshUser = normalizeUser(user);
      if (currentDashboardView === "subscriptions") bodyEl.innerHTML = renderSubscriptionsView(freshUser);
      else if (currentDashboardView === "limits") bodyEl.innerHTML = renderLimitsView(freshUser);
      else bodyEl.innerHTML = renderApiView(freshUser);
    }
    closeProfileMenu();
    showModal(dashboardModal, null, $("#profile-btn"));
  }

  function refreshDashboard() {
    const user = getSessionUser();
    if (!user) {
      closeModal(dashboardModal);
      return;
    }
    const freshUser = normalizeUser(user);
    const bodyEl = $("#dashboard-body");
    if (!bodyEl) return;
    if (currentDashboardView === "subscriptions") bodyEl.innerHTML = renderSubscriptionsView(freshUser);
    else if (currentDashboardView === "limits") bodyEl.innerHTML = renderLimitsView(freshUser);
    else bodyEl.innerHTML = renderApiView(freshUser);
    updateAuthUI();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      /* fall through to legacy copy */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  async function handleDashboardClick(event) {
    const actionEl = event.target.closest("[data-dashboard-action]");
    if (!actionEl) return;
    const action = actionEl.dataset.dashboardAction;
    let user = getSessionUser();
    if (!user) return;
    user = normalizeUser(user);

    if (action === "set-plan") {
      const planKey = actionEl.dataset.plan;
      if (!PLANS[planKey] || planKey === user.plan) return;
      if (apiMode) {
        actionEl.disabled = true;
        try {
          const data = await apiRequest("/api/dashboard/plan", { method: "POST", body: { plan: planKey } });
          serverUser = normalizeUser(data.user);
          refreshDashboard();
          const closeBtn = $("#dashboard-modal .modal-close");
          if (closeBtn) closeBtn.focus({ preventScroll: true });
          toast(`Тариф ${PLANS[planKey].name} подключён (демо).`);
        } catch (err) {
          actionEl.disabled = false;
          if (err.status === 401) handleSessionExpired();
          else toast(err.message || "Не удалось сменить тариф. Попробуйте ещё раз.", "error");
        }
        return;
      }
      const limits = PLANS[planKey].limits;
      const usage = {
        requests: Math.round(limits.requests * (0.14 + Math.random() * 0.16)),
        tokens: Math.round(limits.tokens * (0.1 + Math.random() * 0.18)),
        images: Math.round(limits.images * (0.12 + Math.random() * 0.14)),
      };
      updateUser(user.id, { plan: planKey, usage });
      refreshDashboard();
      const closeBtn = $("#dashboard-modal .modal-close");
      if (closeBtn) closeBtn.focus({ preventScroll: true });
      toast(`Тариф ${PLANS[planKey].name} активирован (демо).`);
    } else if (action === "toggle-key") {
      apiRevealed = !apiRevealed;
      refreshDashboard();
      const toggleBtn = $('#dashboard-body [data-dashboard-action="toggle-key"]');
      if (toggleBtn) toggleBtn.focus({ preventScroll: true });
    } else if (action === "copy-key") {
      let key = user.apiKey;
      if (!key && !apiMode) {
        key = generateApiKey();
        updateUser(user.id, { apiKey: key });
      }
      if (!key) {
        toast("Ключ ещё не создан. Перегенерируйте его и попробуйте снова.", "error");
        return;
      }
      copyText(key).then((ok) => {
        if (ok) toast("API-ключ скопирован в буфер обмена.");
        else toast("Не удалось скопировать ключ. Выделите его вручную.", "error");
      });
    } else if (action === "regen-key") {
      if (apiMode) {
        actionEl.disabled = true;
        try {
          const data = await apiRequest("/api/dashboard/api-key", { method: "POST", body: {} });
          serverUser = normalizeUser(data.user);
          apiRevealed = true;
          refreshDashboard();
          const regenBtn = $('#dashboard-body [data-dashboard-action="regen-key"]');
          if (regenBtn) regenBtn.focus({ preventScroll: true });
          toast("Новый API-ключ создан. Старый ключ больше не действует.");
        } catch (err) {
          actionEl.disabled = false;
          if (err.status === 401) handleSessionExpired();
          else toast(err.message || "Не удалось создать ключ. Попробуйте ещё раз.", "error");
        }
        return;
      }
      const newKey = generateApiKey();
      updateUser(user.id, { apiKey: newKey });
      apiRevealed = true;
      refreshDashboard();
      const regenBtn = $('#dashboard-body [data-dashboard-action="regen-key"]');
      if (regenBtn) regenBtn.focus({ preventScroll: true });
      toast("Новый API-ключ создан. Старый ключ больше не действует.");
    }
  }

  /* ========================================================================
     Header / navigation
     ======================================================================== */

  function initHeader() {
    const toggle = $("#nav-toggle");
    const nav = $("#main-nav");
    const profileBtn = $("#profile-btn");
    const menu = $("#profile-menu");

    // Mark current page link as active (works with clean URLs and file:// too).
    const currentFile = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    $$("#main-nav a[data-nav]").forEach((link) => {
      const href = (link.getAttribute("href") || "").split("#")[0].toLowerCase();
      const active = href === currentFile || (currentFile === "" && href === "index.html");
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page");
    });

    if (toggle && nav) {
      toggle.addEventListener("click", () => {
        const open = !nav.classList.contains("is-open");
        nav.classList.toggle("is-open", open);
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
        if (open) closeProfileMenu();
      });
      nav.addEventListener("click", (event) => {
        const link = event.target.closest("a");
        if (!link) return;
        const isHash = (link.getAttribute("href") || "").startsWith("#");
        if (isHash) {
          nav.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
          toggle.setAttribute("aria-label", "Открыть меню");
        }
      });
    }

    if (profileBtn) {
      profileBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleProfileMenu();
      });
    }

    if (menu) {
      menu.addEventListener("click", (event) => {
        const actionEl = event.target.closest("[data-profile-action]");
        if (!actionEl) return;
        const action = actionEl.dataset.profileAction;
        if (action === "logout") {
          handleLogout();
          return;
        }
        if (["subscriptions", "limits", "api"].includes(action)) {
          openDashboard(action);
        }
      });
    }

    document.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (profileBtn && menu && !event.target.closest(".profile-wrap")) {
        if (!menu.hidden) closeProfileMenu();
      }
      if (toggle && nav && nav.classList.contains("is-open") && !target.closest("#main-nav") && !target.closest("#nav-toggle")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Открыть меню");
      }
    });

    // Auth triggers in page content and footer.
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-open-auth]");
      if (!trigger) return;
      event.preventDefault();
      if (getSessionUser()) {
        openDashboard("subscriptions");
      } else {
        openAuth(trigger.dataset.openAuth === "register" ? "register" : "login");
      }
    });
  }

  /* ========================================================================
     Modals markup injection & auth init
     ======================================================================== */

  function injectModals() {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div class="modal-backdrop" id="auth-modal" hidden>
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <button type="button" class="modal-close" data-close-modal="auth-modal" aria-label="Закрыть окно">${ICONS.close}</button>
          <div class="modal-head">
            <h2 id="auth-title">Вход в аккаунт</h2>
            <p id="auth-subtitle">Войдите, чтобы управлять подпиской, лимитами и API-ключами.</p>
          </div>
          <div class="auth-tabs" role="tablist" aria-label="Вход или регистрация">
            <button type="button" class="auth-tab is-active" role="tab" aria-selected="true" data-auth-tab="login">Вход</button>
            <button type="button" class="auth-tab" role="tab" aria-selected="false" data-auth-tab="register">Регистрация</button>
          </div>

          <form class="auth-form" id="login-form" novalidate>
            <div class="form-alert" id="login-alert" role="alert" hidden></div>
            <div class="field">
              <label for="login-email">Email</label>
              <input type="email" id="login-email" name="email" autocomplete="email" placeholder="name@example.com" required>
              <div class="field-error" role="alert"></div>
            </div>
            <div class="field">
              <label for="login-password">Пароль</label>
              <div class="password-wrap">
                <input type="password" id="login-password" name="password" autocomplete="current-password" placeholder="Ваш пароль" required>
                <button type="button" class="password-toggle" data-password-toggle="login-password" aria-label="Показать пароль">${ICONS.eye}</button>
              </div>
              <div class="field-error" role="alert"></div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">Войти</button>
          </form>

          <form class="auth-form" id="register-form" novalidate hidden>
            <div class="form-alert" id="register-alert" role="alert" hidden></div>
            <div class="field">
              <label for="register-name">Имя</label>
              <input type="text" id="register-name" name="name" autocomplete="name" placeholder="Как к вам обращаться" required>
              <div class="field-error" role="alert"></div>
            </div>
            <div class="field">
              <label for="register-email">Email</label>
              <input type="email" id="register-email" name="email" autocomplete="email" placeholder="name@example.com" required>
              <div class="field-error" role="alert"></div>
            </div>
            <div class="field">
              <label for="register-password">Пароль</label>
              <div class="password-wrap">
                <input type="password" id="register-password" name="password" autocomplete="new-password" placeholder="Минимум 6 символов" required>
                <button type="button" class="password-toggle" data-password-toggle="register-password" aria-label="Показать пароль">${ICONS.eye}</button>
              </div>
              <div class="field-error" role="alert"></div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">Создать аккаунт</button>
          </form>
          <p class="auth-note">Демо-режим: аккаунт и данные хранятся только в этом браузере (localStorage) и не отправляются на сервер.</p>
        </div>
      </div>

      <div class="modal-backdrop" id="dashboard-modal" hidden>
        <div class="modal-card modal-card--wide" role="dialog" aria-modal="true" aria-labelledby="dashboard-title">
          <button type="button" class="modal-close" data-close-modal="dashboard-modal" aria-label="Закрыть окно">${ICONS.close}</button>
          <div class="modal-head">
            <h2 id="dashboard-title">Мои подписки</h2>
            <p id="dashboard-subtitle"></p>
          </div>
          <div id="dashboard-body"></div>
        </div>
      </div>

      <div class="toast-region" id="toast-region" role="status" aria-live="polite"></div>
    `;
    while (wrapper.firstChild) document.body.appendChild(wrapper.firstChild);
  }

  function initAuth() {
    authModal = $("#auth-modal");
    dashboardModal = $("#dashboard-modal");
    toastRegion = $("#toast-region");

    $$(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => setAuthTab(tab.dataset.authTab));
    });

    document.addEventListener("click", (event) => {
      const closer = event.target.closest("[data-close-modal]");
      if (closer) {
        const id = closer.dataset.closeModal;
        closeModal(id === "auth-modal" ? authModal : dashboardModal);
        return;
      }
      const toggle = event.target.closest("[data-password-toggle]");
      if (toggle) {
        const input = document.getElementById(toggle.dataset.passwordToggle);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        toggle.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
        toggle.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
      }
    });

    [authModal, dashboardModal].forEach((modal) => {
      if (!modal) return;
      modal.addEventListener("mousedown", (event) => {
        if (event.target === modal) closeModal(modal);
      });
    });

    document.addEventListener("input", (event) => {
      const input = event.target;
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) {
        const field = input.closest(".field");
        if (field && field.classList.contains("has-error")) {
          setFieldError(input, "");
        }
      }
    });

    const loginForm = $("#login-form");
    const registerForm = $("#register-form");
    if (loginForm) loginForm.addEventListener("submit", handleLoginSubmit);
    if (registerForm) registerForm.addEventListener("submit", handleRegisterSubmit);

    if (dashboardModal) {
      const body = $("#dashboard-body");
      if (body) body.addEventListener("click", handleDashboardClick);
    }

    document.addEventListener("keydown", (event) => {
      if (html.classList.contains("is-navigating")) return;
      const openModal = [dashboardModal, authModal].find((m) => m && !m.hidden);
      if (event.key === "Tab" && openModal) {
        const focusables = getFocusableElements(openModal);
        if (!focusables.length) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !openModal.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !openModal.contains(active)) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (event.key !== "Escape") return;
      if (dashboardModal && !dashboardModal.hidden) {
        closeModal(dashboardModal);
      } else if (authModal && !authModal.hidden) {
        closeModal(authModal);
      } else {
        const menu = $("#profile-menu");
        if (menu && !menu.hidden) {
          closeProfileMenu();
          const btn = $("#profile-btn");
          if (btn) btn.focus();
        }
        closeTransientUI();
      }
    });

    updateAuthUI();
    initApiMode();
  }

  /* ========================================================================
     FAQ
     ======================================================================== */

  function initFaq() {
    const list = $("#faq-list");
    if (!list) return;
    const items = $$(".faq-item", list);
    const searchInput = $("#faq-search");
    const cats = $$(".faq-cat");
    const empty = $("#faq-empty");
    let activeCategory = "all";

    items.forEach((item) => {
      const btn = $(".faq-q", item);
      if (!btn) return;
      btn.addEventListener("click", () => {
        const open = !item.classList.contains("is-open");
        item.classList.toggle("is-open", open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        const panel = $(".faq-panel", item);
        if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
      });
    });

    function applyFilters() {
      const query = (searchInput?.value || "").trim().toLowerCase();
      let visible = 0;
      items.forEach((item) => {
        const matchesCategory = activeCategory === "all" || item.dataset.category === activeCategory;
        const text = (item.textContent || "").toLowerCase();
        const matchesQuery = !query || text.includes(query);
        const show = matchesCategory && matchesQuery;
        item.hidden = !show;
        if (show) visible += 1;
      });
      if (empty) empty.hidden = visible > 0;
    }

    cats.forEach((cat) => {
      cat.addEventListener("click", () => {
        activeCategory = cat.dataset.category || "all";
        cats.forEach((c) => {
          const active = c === cat;
          c.classList.toggle("is-active", active);
          c.setAttribute("aria-pressed", active ? "true" : "false");
        });
        applyFilters();
      });
    });

    if (searchInput) searchInput.addEventListener("input", applyFilters);
    applyFilters();
  }

  /* ========================================================================
     Contact form
     ======================================================================== */

  function initContactForm() {
    const form = $("#contact-form");
    if (!form) return;
    const success = $("#contact-success");
    const submitBtn = form.querySelector('button[type="submit"]');
    let submitting = false;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting) return;
      clearFormErrors(form);
      if (success) success.hidden = true;

      const nameInput = $("#contact-name");
      const emailInput = $("#contact-email");
      const topicInput = $("#contact-topic");
      const messageInput = $("#contact-message");
      const name = nameInput.value.trim();
      const email = emailInput.value.trim();
      const topic = topicInput.value;
      const message = messageInput.value.trim();
      let valid = true;

      if (name.length < 2) {
        setFieldError(nameInput, "Укажите имя (минимум 2 символа).");
        valid = false;
      }
      if (!EMAIL_RE.test(email)) {
        setFieldError(emailInput, "Введите корректный email для ответа.");
        valid = false;
      }
      if (!topic) {
        setFieldError(topicInput, "Выберите тему обращения.");
        valid = false;
      }
      if (message.length < 10) {
        setFieldError(messageInput, "Опишите вопрос подробнее — минимум 10 символов.");
        valid = false;
      }
      if (!valid) {
        const firstInvalid = $(".field.has-error input, .field.has-error select, .field.has-error textarea", form);
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      submitting = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем…";
      }
      try {
        await detectApi();
        if (apiMode) {
          await apiRequest("/api/contact", {
            method: "POST",
            body: { name, email, topic, message },
            auth: false,
          });
        } else {
          // Demo mode: keep the local copy for preview builds.
          await new Promise((resolve) => window.setTimeout(resolve, 550));
          const messages = readStorage(MESSAGES_KEY, []);
          const list = Array.isArray(messages) ? messages : [];
          list.push({ id: `m_${Date.now().toString(36)}`, name, email, topic, message, createdAt: Date.now() });
          writeStorage(MESSAGES_KEY, list.slice(-30));
        }
        form.reset();
        if (success) {
          const nameEl = $("#contact-success-text");
          if (nameEl) nameEl.textContent = apiMode
            ? `Спасибо, ${name}! Сообщение отправлено на сервер ZangetsAi. Мы ответим на ${email} в течение рабочего дня.`
            : `Спасибо, ${name}! Сообщение отправлено (демо). Мы ответим на ${email} в течение рабочего дня.`;
          success.hidden = false;
        }
        toast("Сообщение отправлено. Спасибо за обратную связь!");
      } catch (err) {
        toast(err.message || "Не удалось отправить сообщение. Попробуйте ещё раз.", "error");
      } finally {
        submitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить сообщение";
        }
      }
    });
  }

  /* ========================================================================
     Scroll reveal / footer year / nav links
     ======================================================================== */

  function initReveal() {
    const elements = $$("[data-reveal]");
    if (!elements.length) return;
    if (REDUCED_MOTION || !("IntersectionObserver" in window)) {
      elements.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
    );
    elements.forEach((el) => observer.observe(el));
  }

  function initHeroLogo() {
    const stage = document.querySelector(".hero-visual .orb-stage");
    const img = stage ? stage.querySelector(".orb-core img") : null;
    if (!stage || !img || REDUCED_MOTION) return;
    let hovering = false;
    let rafId = 0;
    let spin = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let lastX = null;
    let lastY = null;

    const render = () => {
      if (!hovering) {
        rafId = 0;
        return;
      }
      spin = (spin + 0.16) % 360;
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      img.style.transform = `perspective(900px) rotateX(${currentX.toFixed(2)}deg) rotateY(${(currentY + spin).toFixed(2)}deg)`;
      rafId = window.requestAnimationFrame(render);
    };

    const start = () => {
      if (hovering) return;
      hovering = true;
      stage.classList.add("is-tracking");
      if (!rafId) rafId = window.requestAnimationFrame(render);
    };

    const move = (event) => {
      if (event.pointerType === "touch") return;
      start();
      const rect = stage.getBoundingClientRect();
      const nx = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
      const ny = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
      let nextY = nx * 22;
      let nextX = -ny * 16;
      // Movement itself pushes the logo in the direction the cursor went.
      if (lastX !== null && lastY !== null) {
        nextY = clamp(nextY + (event.clientX - lastX) * 0.8, -34, 34);
        nextX = clamp(nextX - (event.clientY - lastY) * 0.5, -26, 26);
      }
      lastX = event.clientX;
      lastY = event.clientY;
      targetX = nextX;
      targetY = nextY;
    };

    const end = () => {
      if (!hovering) return;
      hovering = false;
      stage.classList.remove("is-tracking");
      lastX = null;
      lastY = null;
      targetX = 0;
      targetY = 0;
      currentX = 0;
      currentY = 0;
      spin = 0;
      img.style.transform = "";
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    stage.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") start();
    });
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", end);
    stage.addEventListener("pointercancel", end);
  }

  function initMisc() {
    $$("[data-year]").forEach((el) => {
      el.textContent = String(new Date().getFullYear());
    });
  }

  /* ========================================================================
     Navigation interception
     ======================================================================== */

  function initNavigation() {
    document.addEventListener("click", (event) => {
      const link = event.target instanceof Element ? event.target.closest("a[data-transition]") : null;
      if (!link) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      event.preventDefault();
      closeTransientUI();
      closeAllModals();
      startTransition(new URL(link.href, window.location.href).href);
    });

    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      // Returned from bfcache: drop any leftover overlay and reset lock state.
      $$(".transition-overlay").forEach((el) => el.remove());
      html.classList.remove("is-navigating", "is-arriving");
      transitioning = false;
      unlockPage();
      updateAuthUI();
    });
  }

  /* ========================================================================
     Boot
     ======================================================================== */

  function init() {
    initArrival();
    injectModals();
    initHeader();
    initAuth();
    initFaq();
    initContactForm();
    initHeroLogo();
    initReveal();
    initMisc();
    initNavigation();
    prepareSamples();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
