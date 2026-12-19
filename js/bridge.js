/* ZanCode — мост WebView2 ↔ C++: вызовы API, события, тосты, иконки, утилиты */
(function () {
  'use strict';
  const Z = (window.Zan = window.Zan || {});
  const pending = new Map();
  let seq = 1;

  // ---------- Шина событий ----------
  const listeners = new Map();
  Z.on = function (type, fn) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
    return () => Z.off(type, fn);
  };
  Z.off = function (type, fn) {
    const arr = listeners.get(type);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  };
  Z.fire = function (type, data) {
    const arr = listeners.get(type);
    if (!arr) return;
    for (const fn of arr.slice()) {
      try { fn(data); } catch (e) { console.error('listener ' + type, e); }
    }
  };

  // ---------- Транспорт ----------
  const wv = window.chrome && window.chrome.webview;
  function onMessage(e) {
    const d = e && e.data;
    if (!d || typeof d !== 'object') return;
    if (Object.prototype.hasOwnProperty.call(d, 'id') && Object.prototype.hasOwnProperty.call(d, 'ok')) {
      const p = pending.get(d.id);
      if (!p) return;
      pending.delete(d.id);
      if (d.ok) p.resolve(d.result);
      else p.reject(new Error(d.error || 'Ошибка вызова API'));
      return;
    }
    if (d.type && typeof d.type === 'string') Z.fire(d.type, d);
  }
  if (wv) wv.addEventListener('message', onMessage);

  Z.api = function (method, params) {
    return new Promise((resolve, reject) => {
      if (!wv) { reject(new Error('WebView2 недоступен (откройте приложение ZanCode)')); return; }
      const id = 'r' + (seq++);
      pending.set(id, { resolve, reject, method });
      wv.postMessage({ id, method, params: params || {} });
    });
  };
  Z.call = Z.api;

  // ---------- Утилиты ----------
  Z.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  Z.escAttr = Z.esc;
  Z.$ = function (sel, root) { return (root || document).querySelector(sel); };
  Z.$$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };
  Z.uid = function (prefix) { return (prefix || 'u_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  Z.debounce = function (fn, ms) {
    let t = 0;
    return function () {
      const args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(self, args), ms);
    };
  };
  Z.sleep = function (ms) { return new Promise((r) => setTimeout(r, ms)); };
  Z.fmtBytes = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' Б';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' КБ';
    if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(1) + ' МБ';
    return (n / 1073741824).toFixed(2) + ' ГБ';
  };
  Z.fmtMs = function (ms) {
    ms = Number(ms) || 0;
    if (ms < 1000) return Math.max(0, Math.round(ms)) + ' мс';
    return (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' с';
  };
  Z.fmtTime = function (ts) {
    if (!ts) return '';
    const d = new Date(ts), now = new Date();
    const p = (x) => String(x).padStart(2, '0');
    const hm = p(d.getHours()) + ':' + p(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return hm;
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + hm;
  };
  Z.fmtTokens = function (n) {
    n = Number(n) || 0;
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 10000) return (n / 1000).toFixed(0) + 'K';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return String(n);
  };

  // Все внешние ссылки ведут на zangetsai.github.io (пути внутри сайта сохраняются)
  Z.SITE = 'https://zangetsai.github.io/';
  Z.siteUrl = function (raw) {
    let u = String(raw == null ? '' : raw).trim();
    if (!u) return Z.SITE;
    if (/^https?:\/\//i.test(u)) {
      try {
        const parsed = new URL(u);
        if (parsed.hostname.toLowerCase() === 'zangetsai.github.io') {
          return 'https://zangetsai.github.io' + parsed.pathname + parsed.search + parsed.hash;
        }
      } catch (e) { /* ignore */ }
      return Z.SITE;
    }
    if (u.startsWith('//')) return Z.siteUrl('https:' + u);
    if (/^zangetsai\.github\.io(\/|$)/i.test(u)) return 'https://' + u;
    if (u.startsWith('#')) return Z.SITE + u;
    if (u.startsWith('/')) return 'https://zangetsai.github.io' + u;
    return 'https://zangetsai.github.io/' + u;
  };
  Z.openSite = function (url) {
    // навигация через C++ (ShellExecute + проверка домена)
    if (Z.openSiteHandler) { Z.openSiteHandler(Z.siteUrl(url)); return; }
    Z.api('site.open', { url: url || Z.SITE }).catch(() => {});
  };

  // ---------- Тосты ----------
  Z.toast = function (text, kind, ms) {
    const box = document.getElementById('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    const ico = kind === 'err' ? 'alert' : kind === 'warn' ? 'info' : 'check';
    el.innerHTML = '<span class="ico">' + Z.icon(ico) + '</span><span>' + Z.esc(text) + '</span>';
    box.appendChild(el);
    const life = ms || (kind === 'err' ? 6500 : 3800);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 280);
    }, life);
    return el;
  };

  // ---------- Иконки (inline SVG, stroke = currentColor) ----------
  const ICONS = {
    plus: 'M12 5v14M5 12h14',
    x: 'M6 6l12 12M18 6L6 18',
    minus: 'M5 12h14',
    check: 'M4.5 12.5l5 5 10-11',
    chevron: 'M6 9l6 6 6-6',
    right: 'M9 6l6 6-6 6',
    send: 'M12 19V5M6 11l6-6 6 6',
    stop: 'M7 7h10v10H7z',
    paperclip: 'M21 11.5l-8.8 8.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.2-7.2',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z',
    sliders: 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4',
    sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z',
    plug: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8zM12 16v5',
    puzzle: 'M10 4a2 2 0 1 1 4 0v1h3a1 1 0 0 1 1 1v3h1a2 2 0 1 1 0 4h-1v3a1 1 0 0 1-1 1h-3v-1a2 2 0 1 0-4 0v1H7a1 1 0 0 1-1-1v-3H5a2 2 0 1 1 0-4h1V6a1 1 0 0 1 1-1h3V4z',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
    file: 'M6 3h8l4 4v14H6V3zM14 3v4h4',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    refresh: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6',
    external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
    bug: 'M8 8a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0V8zM4 10h4M16 10h4M4 15h4M16 15h4M9 20l1-2M15 20l-1-2M9 4l1 2M15 4l-1 2',
    play: 'M7 5l12 7-12 7V5z',
    terminal: 'M4 6h16v12H4zM7 10l3 2-3 2M12 14h4',
    key: 'M14 7a4 4 0 1 1-3.5 5.9L4 19.4V21h3v-2h2v-2h2l1-1a4 4 0 0 0 2-9zM15.5 8.5h.01',
    shield: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3zM8.5 12l2.5 2.5 4.5-5',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
    alert: 'M12 4l9 16H3L12 4zM12 10v4M12 17h.01',
    copy: 'M9 9h11v11H9V9zM5 15H4V4h11v1',
    edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
    close: 'M6 6l12 12M18 6L6 18',
    minimize: 'M5 12h14',
    maximize: 'M5 5h14v14H5z',
    restore: 'M8 8V4h12v12h-4M4 8h12v12H4z',
    message: 'M4 5h16v11H9l-5 4V5z',
    brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4H9zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1V4h3z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    fileText: 'M6 3h8l4 4v14H6V3zM14 3v4h4M9 12h6M9 16h6',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
    user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5',
    userPlus: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 20c1.2-3.6 3.9-5.5 7-5.5s5.8 1.9 7 5.5M19 7v6M16 10h6',
    logIn: 'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M9 12h11M16 8l4 4-4 4',
    logOut: 'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5zM12 14v3',
    mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyeOff: 'M4 4l16 16M10 5.8c.7-.2 1.3-.3 2-.3 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.3 7.3C3.8 9 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
    arrowLeft: 'M19 12H5M11 6l-6 6 6 6'
  };
  Z.icon = function (name) {
    const d = ICONS[name] || ICONS.info;
    return '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  };
  Z.hydrateIcons = function (root) {
    Z.$$('[data-ico]', root || document).forEach((el) => {
      const name = el.getAttribute('data-ico');
      if (!name || name === '1') return;
      if (el.dataset.icoDone === name) return;
      el.innerHTML = Z.icon(name);
      el.dataset.icoDone = name;
    });
  };

  // ---------- Диалог подтверждения / ввода ----------
  let dlgResolve = null;
  Z.dialog = function (opts) {
    const modal = document.getElementById('dialog');
    const title = document.getElementById('dlgTitle');
    const text = document.getElementById('dlgText');
    const input = document.getElementById('dlgInput');
    const ok = document.getElementById('dlgOk');
    const cancel = document.getElementById('dlgCancel');
    if (!modal) return Promise.resolve(false);
    title.textContent = opts.title || 'Подтверждение';
    text.textContent = opts.text || '';
    text.hidden = !opts.text;
    const withInput = opts.input !== undefined && opts.input !== null;
    input.hidden = !withInput;
    input.value = withInput ? String(opts.input) : '';
    input.placeholder = opts.placeholder || '';
    ok.textContent = opts.okText || 'ОК';
    ok.className = 'btn ' + (opts.danger ? 'danger' : 'primary');
    cancel.hidden = !!opts.hideCancel;
    modal.hidden = false;
    setTimeout(() => { if (withInput) { input.focus(); input.select(); } else ok.focus(); }, 30);
    return new Promise((resolve) => {
      dlgResolve = resolve;
      ok.onclick = () => closeDlg(withInput ? input.value : true);
      cancel.onclick = () => closeDlg(null);
      modal.querySelectorAll('[data-dialog-cancel]').forEach((b) => { b.onclick = () => closeDlg(null); });
      input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } };
    });
  };
  function closeDlg(val) {
    const modal = document.getElementById('dialog');
    if (modal) modal.hidden = true;
    const r = dlgResolve; dlgResolve = null;
    if (r) r(val);
  }
  Z.confirm = function (title, text, okText, danger) {
    return Z.dialog({ title, text, okText: okText || 'Подтвердить', danger: !!danger }).then((v) => v === true);
  };
  Z.prompt = function (title, text, value, placeholder) {
    return Z.dialog({ title, text, input: value || '', placeholder, okText: 'Сохранить' });
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('dialog');
      if (modal && !modal.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeDlg(null); }
    }
  });

  // ---------- Копирование ----------
  Z.copyText = async function (text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      if (btn) {
        const old = btn.innerHTML;
        btn.classList.add('copied');
        btn.innerHTML = Z.icon('check') + '<span>Скопировано</span>';
        setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = old; }, 1400);
      }
      return true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        return true;
      } catch (e2) { Z.toast('Не удалось скопировать', 'err'); return false; }
    }
  };
})();
