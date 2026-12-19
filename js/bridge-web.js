/* ZanCode Web Bridge — чистый JS-бэкенд для браузера (GitHub Pages, PWA)
 * Заменяет C++ core: провайдеры, чат, стриминг, состояние, шифрование ключей
 * API совместим с bridge.js: Z.api, Z.on, Z.fire, Z.state, Z.settings, ...
 */
(function () {
  'use strict';

  // ============================================================
  //  Глобальные объекты
  // ============================================================
  const Z = (window.Zan = window.Zan || {});
  const listeners = new Map();
  const pending = new Map();
  let seq = 1;

  // ============================================================
  //  Утилиты шифрования (AES-GCM + PBKDF2)
  // ============================================================
  const CRYPTO = {
    async deriveKey(password, salt) {
      const enc = new TextEncoder();
      const baseKey = await crypto.subtle.importKey(
        'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
      );
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    },

    async encrypt(data, password) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await this.deriveKey(password, salt);
      const enc = new TextEncoder();
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(data));
      return { salt: Array.from(salt), iv: Array.from(iv), ct: Array.from(new Uint8Array(ciphertext)) };
    },

    async decrypt(obj, password) {
      const key = await this.deriveKey(password, new Uint8Array(obj.salt));
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(obj.iv) },
        key,
        new Uint8Array(obj.ct)
      );
      return new TextDecoder().decode(decrypted);
    }
  };

  // ============================================================
  //  Хранилище (localStorage + IndexedDB для больших данных)
  // ============================================================
  const STORAGE = {
    async get(key) {
      const v = localStorage.getItem('zancode:' + key);
      return v ? JSON.parse(v) : null;
    },
    async set(key, value) {
      localStorage.setItem('zancode:' + key, JSON.stringify(value));
    },
    async remove(key) {
      localStorage.removeItem('zancode:' + key);
    },
    async clear() {
      Object.keys(localStorage).filter(k => k.startsWith('zancode:')).forEach(k => localStorage.removeItem(k));
    }
  };

  // ============================================================
  //  Состояние приложения
  // ============================================================
  Z.state = {
    settings: {
      mode: 'agent',
      activeProviderId: '',
      activeModel: '',
      glassBlur: 12,
      showOrb: true,
      sidebarCollapsed: false,
      workspace: '',
      theme: 'dark'
    },
    providers: [],
    sessions: [],
    mcpServers: [],
    transfers: []
  };
  Z.plugins = [];
  Z.commands = [];
  Z.mcpStatuses = [];
  Z.info = { version: '3.0.0-web', platform: 'web' };
  Z.uiPlugins = [];

  // ============================================================
  //  События
  // ============================================================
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

  // ============================================================
  //  Мастер-пароль для шифрования ключей
  // ============================================================
  let masterPassword = null;
  let cryptoReady = false;

  async function ensureMasterPassword() {
    if (masterPassword) return masterPassword;
    const stored = await STORAGE.get('master_key_hash');
    if (stored) {
      const pw = await Z.prompt('Мастер-пароль', 'Введите мастер-пароль для расшифровки API-ключей:', '', 'Мастер-пароль');
      if (!pw) throw new Error('Мастер-пароль не введён');
      // Проверка хеша (простая проверка через попытку расшифровать)
      const test = await STORAGE.get('test_enc');
      if (test) {
        try { await CRYPTO.decrypt(test, pw); } catch { throw new Error('Неверный мастер-пароль'); }
      }
      masterPassword = pw;
      cryptoReady = true;
      return pw;
    } else {
      // Первый запуск — создаём мастер-пароль
      const pw = await Z.prompt('Создайте мастер-пароль', 'Придумайте мастер-пароль для защиты API-ключей (нельзя восстановить, если забудете):', '', 'Мастер-пароль');
      if (!pw) throw new Error('Мастер-пароль не задан');
      const confirm = await Z.prompt('Подтвердите мастер-пароль', 'Повторите мастер-пароль:', '', 'Мастер-пароль');
      if (pw !== confirm) throw new Error('Пароли не совпадают');
      masterPassword = pw;
      cryptoReady = true;
      // Сохраняем тестовый зашифрованный объект для проверки пароля
      const testEnc = await CRYPTO.encrypt('test', pw);
      await STORAGE.set('test_enc', testEnc);
      await STORAGE.set('master_key_hash', 'set');
      return pw;
    }
  }

  function clearMasterPassword() {
    masterPassword = null;
    cryptoReady = false;
  }

  // ============================================================
  //  Загрузка/сохранение состояния
  // ============================================================
  async function loadState() {
    try {
      const saved = await STORAGE.get('state');
      if (saved) {
        Z.state = saved;
        if (!Z.state.settings) Z.state.settings = {};
        if (!Array.isArray(Z.state.providers)) Z.state.providers = [];
        if (!Array.isArray(Z.state.sessions)) Z.state.sessions = [];
        if (!Array.isArray(Z.state.mcpServers)) Z.state.mcpServers = [];
        if (!Array.isArray(Z.state.transfers)) Z.state.transfers = [];
      }
      Z.applySettings();
      Z.fire('state.changed', Z.state);
    } catch (e) {
      console.error('loadState error:', e);
    }
  }

  async function saveState() {
    try {
      await STORAGE.set('state', Z.state);
    } catch (e) {
      console.error('saveState error:', e);
    }
  }

  Z.saveState = saveState;
  Z.saveSettings = async function (patch) {
    if (!patch) return Z.state;
    Z.state.settings = Object.assign({}, Z.state.settings, patch);
    Z.applySettings();
    return Z.saveState();
  };

  // ============================================================
  //  API-ключи: зашифрованное хранилище
  // ============================================================
  async function getKeyStore() {
    await ensureMasterPassword();
    const stored = await STORAGE.get('keys');
    return stored || {};
  }

  async function setKeyStore(store) {
    await ensureMasterPassword();
    await STORAGE.set('keys', store);
  }

  async function encryptKey(providerId, apiKey) {
    const store = await getKeyStore();
    const encrypted = await CRYPTO.encrypt(apiKey, masterPassword);
    store[providerId] = encrypted;
    await setKeyStore(store);
  }

  async function decryptKey(providerId) {
    const store = await getKeyStore();
    const obj = store[providerId];
    if (!obj) return null;
    try {
      return await CRYPTO.decrypt(obj, masterPassword);
    } catch {
      return null;
    }
  }

  async function removeKey(providerId) {
    const store = await getKeyStore();
    delete store[providerId];
    await setKeyStore(store);
  }

  Z.getProviderKey = async function (providerId) {
    const p = Z.providerById(providerId);
    if (!p) return null;
    if (Z.isLocalUrl(p.baseUrl)) return ''; // локальные серверы не требуют ключа
    return decryptKey(providerId);
  };

  // ============================================================
  //  Провайдеры: списки моделей
  // ============================================================
  const PROVIDER_DEFAULTS = {
    openai: { path: '/chat/completions', headers: { 'Authorization': 'Bearer {key}', 'Content-Type': 'application/json' } },
    anthropic: { path: '/v1/messages', headers: { 'x-api-key': '{key}', 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' } },
    gemini: { path: '/models/{model}:streamGenerateContent?key={key}', headers: { 'Content-Type': 'application/json' } }
  };

  async function fetchModels(provider) {
    const key = await Z.getProviderKey(provider.id);
    const base = provider.baseUrl.replace(/\/+$/, '');
    const type = provider.type || 'openai';
    const def = PROVIDER_DEFAULTS[type] || PROVIDER_DEFAULTS.openai;

    try {
      let url, headers;
      if (type === 'gemini') {
        url = base + def.path.replace('{key}', key).replace('{model}', '');
        headers = def.headers;
      } else {
        url = base + def.path;
        headers = Object.fromEntries(Object.entries(def.headers).map(([k, v]) => [k, v.replace('{key}', key)]));
      }

      const res = await fetch(url, { method: 'GET', headers });
      if (!res.ok) throw new Error(res.status + ' ' + res.statusText);

      const data = await res.json();
      let models = [];

      if (type === 'openai' || type === 'anthropic' || type === 'custom') {
        models = (data.data || data.models || []).map(m => m.id || m.name).filter(Boolean);
      } else if (type === 'gemini') {
        models = (data.models || []).map(m => m.name?.replace('models/', '')).filter(Boolean);
      }

      return models.filter(m => !m.includes('embedding') && !m.includes('moderation') && !m.includes('tts'));
    } catch (e) {
      console.error('fetchModels error:', e);
      throw e;
    }
  }

  // ============================================================
  //  Чат: нестриминг и стриминг
  // ============================================================
  async function chatSend(payload) {
    const { sessionId, text, images, providerId, model, mode } = payload;
    const provider = Z.providerById(providerId);
    if (!provider) throw new Error('Провайдер не найден');

    const key = await Z.getProviderKey(providerId);
    const base = provider.baseUrl.replace(/\/+$/, '');
    const type = provider.type || 'openai';
    const def = PROVIDER_DEFAULTS[type] || PROVIDER_DEFAULTS.openai;

    // Формируем историю сообщений
    const sess = Z.sessionById(sessionId);
    const history = (sess && Array.isArray(sess.messages) ? sess.messages : [])
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: m.content }));

    const messages = [
      ...history,
      { role: 'user', content: text }
    ];

    // Добавляем изображения если есть
    if (images && images.length) {
      const lastMsg = messages[messages.length - 1];
      lastMsg.content = [
        { type: 'text', text: lastMsg.content },
        ...images.map(img => ({ type: 'image_url', image_url: { url: img } }))
      ];
    }

    let url, headers, body;
    if (type === 'gemini') {
      url = base + '/models/' + model + ':streamGenerateContent?key=' + key;
      headers = { 'Content-Type': 'application/json' };
      body = JSON.stringify({
        contents: messages.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: Array.isArray(m.content) ? m.content : [{ text: m.content }]
        })),
        generationConfig: { maxOutputTokens: 8192, temperature: 0.7 }
      });
    } else if (type === 'anthropic') {
      url = base + '/v1/messages';
      headers = { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' };
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
      const userMsgs = messages.filter(m => m.role !== 'system');
      body = JSON.stringify({
        model,
        max_tokens: 8192,
        temperature: 0.7,
        system: system || undefined,
        messages: userMsgs
      });
    } else {
      // OpenAI-совместимый
      url = base + '/chat/completions';
      headers = { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' };
      body = JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: 8192,
        stream: true
      });
    }

    const res = await fetch(url, { method: 'POST', headers, body });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(res.status + ' ' + (err || res.statusText));
    }

    return { response: res };
  }

  async function* chatStream(payload) {
    const { response } = await chatSend(payload);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const parsed = JSON.parse(data);
            yield parsed;
          } catch { /* ignore */ }
        }
      }
    }
  }

  // ============================================================
  //  Сессии
  // ============================================================
  function createSession(data = {}) {
    return {
      id: Z.uid('sess_'),
      title: data.title || 'Новый чат',
      messages: data.messages || [],
      providerId: data.providerId || '',
      model: data.model || '',
      mode: data.mode || 'agent',
      usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  // ============================================================
  //  Реализация Z.api (заменяет C++ bridge)
  // ============================================================
  Z.api = async function (method, params = {}) {
    const id = 'r' + (seq++);

    try {
      switch (method) {
        // ---------- App ----------
        case 'app.ready':
          await loadState();
          return { state: Z.state, plugins: Z.plugins, commands: Z.commands, mcp: Z.mcpStatuses, info: Z.info, profile: null };

        case 'app.openPath':
          Z.toast('Открытие папок не поддерживается в веб-версии', 'warn');
          return {};

        // ---------- State ----------
        case 'state.save':
          await saveState();
          return { state: Z.state };

        // ---------- Sessions ----------
        case 'chat.send': {
          const payload = params;
          let sessionId = payload.sessionId || '';
          let sess = sessionId ? Z.sessionById(sessionId) : null;

          if (!sess) {
            sess = createSession({
              providerId: payload.providerId,
              model: payload.model,
              mode: payload.mode
            });
            Z.state.sessions.unshift(sess);
            sessionId = sess.id;
          }

          // Добавляем пользовательское сообщение
          const userMsg = {
            role: 'user',
            content: payload.text,
            images: payload.images || [],
            timestamp: Date.now()
          };
          sess.messages.push(userMsg);

          // Создаём запрос
          const reqId = 'r' + (seq++);
          Z.fire('chat.start', { reqId, sessionId: sess.id });

          // Запускаем стриминг асинхронно
          (async () => {
            let assistantMsg = { role: 'assistant', content: '', tool_calls: [], timestamp: Date.now() };
            let fullText = '';

            try {
              for await (const chunk of chatStream(payload)) {
                // OpenAI-совместимый формат
                if (chunk.choices?.[0]?.delta?.content) {
                  const delta = chunk.choices[0].delta.content;
                  fullText += delta;
                  Z.fire('chat.delta', { reqId, delta });
                }
                if (chunk.choices?.[0]?.delta?.reasoning) {
                  const delta = chunk.choices[0].delta.reasoning;
                  assistantMsg.reasoning = (assistantMsg.reasoning || '') + delta;
                  Z.fire('chat.reasoning', { reqId, delta });
                }
                if (chunk.choices?.[0]?.finish_reason) {
                  assistantMsg.content = fullText;
                  sess.messages.push(assistantMsg);
                  Z.fire('chat.turn_end', { reqId, sessionId: sess.id, message: assistantMsg });
                  Z.fire('chat.done', { reqId, sessionId: sess.id, session: sess });
                  break;
                }
              }
            } catch (e) {
              Z.fire('chat.error', { reqId, error: e.message, sessionId: sess.id });
            }
            await saveState();
          })();

          return { sessionId: sess.id, reqId, session: sess, userMessage: userMsg };
        }

        case 'chat.cancel': {
          // В веб-версии отмена не реализована полностью (нет AbortController в цепочке)
          Z.toast('Отмена генерации: обновите страницу', 'warn');
          return {};
        }

        case 'sessions.rename': {
          const { id, title } = params;
          const s = Z.sessionById(id);
          if (!s) throw new Error('Сессия не найдена');
          s.title = title;
          s.updatedAt = Date.now();
          await saveState();
          return { title };
        }

        case 'sessions.delete': {
          const { id } = params;
          Z.state.sessions = (Z.state.sessions || []).filter(s => s && s.id !== id);
          await saveState();
          return {};
        }

        // ---------- Providers ----------
        case 'providers.list': {
          const force = params.forceRefresh;
          if (force) {
            for (const p of Z.state.providers) {
              if (p.hasKey || Z.isLocalUrl(p.baseUrl)) {
                try {
                  const models = await fetchModels(p);
                  p.models = models;
                  if (models.length && !p.model) p.model = models[0];
                } catch (e) {
                  console.error('fetch models for', p.id, e);
                }
              }
            }
            await saveState();
          }
          return { providers: Z.state.providers };
        }

        case 'providers.models': {
          const { providerId } = params;
          const p = Z.providerById(providerId);
          if (!p) throw new Error('Провайдер не найден');
          const models = await fetchModels(p);
          p.models = models;
          if (models.length && !p.model) p.model = models[0];
          await saveState();
          return { models, state: Z.state };
        }

        // ---------- Profile ----------
        case 'profile.login':
          Z.toast('Авторизация в веб-версии не требуется (ключи хранятся локально)', 'info');
          return { profile: { local: true } };

        case 'profile.logout':
          clearMasterPassword();
          return {};

        // ---------- Approval ----------
        case 'approval.resolve':
          Z.toast('Подтверждения инструментов в веб-версии не поддерживаются', 'warn');
          return { ok: false };

        // ---------- Site ----------
        case 'site.open': {
          const url = Z.siteUrl(params.url);
          window.open(url, '_blank');
          return {};
        }

        // ---------- Tools / Plugins / MCP ----------
        case 'plugins.list':
        case 'mcp.list':
        case 'mcp.start':
        case 'mcp.stop':
        case 'tools.execute':
          Z.toast('Плагины, MCP и инструменты в веб-версии пока не поддерживаются', 'warn');
          return { result: null };

        // ---------- Files ----------
        case 'fs.read':
        case 'fs.write':
        case 'fs.list':
        case 'fs.remove':
          Z.toast('Файловая система в веб-версии недоступна', 'warn');
          return { error: 'Not available in web version' };

        default:
          throw new Error('Неизвестный метод: ' + method);
      }
    } catch (e) {
      throw e;
    }
  };

  // ============================================================
  //  Инициализация при загрузке
  // ============================================================
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      await loadState();
      Z.fire('state.ready', Z.state);
    } catch (e) {
      console.error('ZanCode web init error:', e);
    }
  });

  // ============================================================
  //  Утилиты (совместимость с bridge.js)
  // ============================================================
  Z.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  Z.escAttr = Z.esc;
  Z.$ = function (sel, root) { return (root || document).querySelector(sel); };
  Z.$$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };
  Z.uid = function (prefix) { return (prefix || 'u_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  Z.debounce = function (fn, ms) { let t = 0; return function () { const args = arguments, self = this; clearTimeout(t); t = setTimeout(() => fn.apply(self, args), ms); }; };
  Z.sleep = function (ms) { return new Promise((r) => setTimeout(r, ms)); };
  Z.fmtBytes = function (n) { n = Number(n) || 0; if (n < 1024) return n + ' Б'; if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' КБ'; if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(1) + ' МБ'; return (n / 1073741824).toFixed(2) + ' ГБ'; };
  Z.fmtMs = function (ms) { ms = Number(ms) || 0; if (ms < 1000) return Math.max(0, Math.round(ms)) + ' мс'; return (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' с'; };
  Z.fmtTime = function (ts) { if (!ts) return ''; const d = new Date(ts), now = new Date(); const p = (x) => String(x).padStart(2, '0'); const hm = p(d.getHours()) + ':' + p(d.getMinutes()); if (d.toDateString() === now.toDateString()) return hm; return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + hm; };
  Z.fmtTokens = function (n) { n = Number(n) || 0; if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'; if (n >= 10000) return (n / 1000).toFixed(0) + 'K'; if (n >= 1000) return (n / 1000).toFixed(1) + 'K'; return String(n); };

  Z.SITE = 'https://zangetsai.github.io/';
  Z.siteUrl = function (raw) {
    let u = String(raw == null ? '' : raw).trim();
    if (!u) return Z.SITE;
    if (/^https?:\/\//i.test(u)) {
      try { const parsed = new URL(u); if (parsed.hostname.toLowerCase() === 'zangetsai.github.io') return 'https://zangetsai.github.io' + parsed.pathname + parsed.search + parsed.hash; } catch (e) {}
      return Z.SITE;
    }
    if (u.startsWith('//')) return Z.siteUrl('https:' + u);
    if (/^zangetsai\.github\.io(\/|$)/i.test(u)) return 'https://' + u;
    if (u.startsWith('#')) return Z.SITE + u;
    if (u.startsWith('/')) return 'https://zangetsai.github.io' + u;
    return 'https://zangetsai.github.io/' + u;
  };
  Z.openSite = function (url) { window.open(Z.siteUrl(url), '_blank'); };

  Z.toast = function (text, kind, ms) {
    const box = document.getElementById('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    const ico = kind === 'err' ? 'alert' : kind === 'warn' ? 'info' : 'check';
    el.innerHTML = '<span class="ico">' + Z.icon(ico) + '</span><span>' + Z.esc(text) + '</span>';
    box.appendChild(el);
    const life = ms || (kind === 'err' ? 6500 : 3800);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, life);
    return el;
  };

  // Иконки (те же, что в bridge.js)
  const ICONS = { plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', minus: 'M5 12h14', check: 'M4.5 12.5l5 5 10-11', chevron: 'M6 9l6 6 6-6', right: 'M9 6l6 6-6 6', send: 'M12 19V5M6 11l6-6 6 6', stop: 'M7 7h10v10H7z', paperclip: 'M21 11.5l-8.8 8.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.2-7.2', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z', sliders: 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4', sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z', plug: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8zM12 16v5', puzzle: 'M10 4a2 2 0 1 1 4 0v1h3a1 1 0 0 1 1 1v3h1a2 2 0 1 1 0 4h-1v3a1 1 0 0 1-1 1h-3v-1a2 2 0 1 0-4 0v1H7a1 1 0 0 1-1-1v-3H5a2 2 0 1 1 0-4h1V6a1 1 0 0 1 1-1h3V4z', folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z', file: 'M6 3h8l4 4v14H6V3zM14 3v4h4', download: 'M12 4v11M7 11l5 5 5-5M5 20h14', upload: 'M12 16V5M7 9l5-5 5 5M5 20h14', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', refresh: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6', external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', bug: 'M8 8a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0V8zM4 10h4M16 10h4M4 15h4M16 15h4M9 20l1-2M15 20l-1-2M9 4l1 2M15 4l-1 2', play: 'M7 5l12 7-12 7V5z', terminal: 'M4 6h16v12H4zM7 10l3 2-3 2M12 14h4', key: 'M14 7a4 4 0 1 1-3.5 5.9L4 19.4V21h3v-2h2v-2h2l1-1a4 4 0 0 0 2-9zM15.5 8.5h.01', shield: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3zM8.5 12l2.5 2.5 4.5-5', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', alert: 'M12 4l9 16H3L12 4zM12 10v4M12 17h.01', copy: 'M9 9h11v11H9V9zM5 15H4V4h11v1', edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4', close: 'M6 6l12 12M18 6L6 18', minimize: 'M5 12h14', maximize: 'M5 5h14v14H5z', restore: 'M8 8V4h12v12h-4M4 8h12v12H4z', message: 'M4 5h16v11H9l-5 4V5z', brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4H9zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1V4h3z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', fileText: 'M6 3h8l4 4v14H6V3zM14 3v4h4M9 12h6M9 16h6', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5', userPlus: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 20c1.2-3.6 3.9-5.5 7-5.5s5.8 1.9 7 5.5M19 7v6M16 10h6', logIn: 'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M9 12h11M16 8l4 4-4 4', logOut: 'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5zM12 14v3', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', eyeOff: 'M4 4l16 16M10 5.8c.7-.2 1.3-.3 2-.3 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.3 7.3C3.8 9 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2', arrowLeft: 'M19 12H5M11 6l-6 6 6 6' };
  Z.icon = function (name) { const d = ICONS[name] || ICONS.info; return '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  Z.hydrateIcons = function (root) { Z.$$('[data-ico]', root || document).forEach((el) => { const name = el.getAttribute('data-ico'); if (!name || name === '1') return; if (el.dataset.icoDone === name) return; el.innerHTML = Z.icon(name); el.dataset.icoDone = name; }); };

  // Диалоги (упрощённые)
  Z.dialog = function (opts) { return Promise.resolve(null); };
  Z.confirm = function (title, text, okText, danger) { return window.confirm(text + '\n\n' + (okText || 'OK') + (danger ? ' (dangerous)' : '')); };
  Z.prompt = function (title, text, value, placeholder) { return window.prompt(text, value); };

  Z.copyText = async function (text, btn) {
    try { await navigator.clipboard.writeText(text); if (btn) { const old = btn.innerHTML; btn.innerHTML = Z.icon('check') + '<span>Скопировано</span>'; setTimeout(() => btn.innerHTML = old, 1400); } return true; } catch { return false; }
  };

  Z.applySettings = function () {
    const s = Z.settings();
    const root = document.documentElement;
    const blur = Number(s.glassBlur);
    if (Number.isFinite(blur) && blur >= 0 && blur <= 60) root.style.setProperty('--glass-blur', blur + 'px');
    const stage = document.getElementById('stage');
    if (stage) stage.classList.toggle('no-orb', s.showOrb === false);
    const app = document.getElementById('app');
    if (app) app.classList.toggle('sb-collapsed', !!s.sidebarCollapsed);
  };

  Z.isLocalUrl = function (u) {
    try { const h = new URL(String(u || '')).hostname.toLowerCase(); return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || /^192\.168\./.test(h) || /^10\./.test(h); } catch { return false; }
  };

  Z.providerById = function (id) { return (Z.state.providers || []).find(p => p && p.id === id) || null; };
  Z.sessionById = function (id) { return (Z.state.sessions || []).find(s => s && s.id === id) || null; };
  Z.mcpStatus = function (serverId) { return (Z.mcpStatuses || []).find(s => s && s.serverId === serverId) || null; };
  Z.mcpConfig = function (serverId) { return (Z.state.mcpServers || []).find(s => s && s.id === serverId) || null; };
  Z.enabledPlugins = function () { return (Z.plugins || []).filter(p => p && p.enabled && p.valid !== false); };

  // ============================================================
  //  Рендер Markdown (упрощённый)
  // ============================================================
  Z.renderMarkdown = function (text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code class="lang-$1">$2</code></pre>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      .replace(/^\- (.+)$/gm, '<li>$1</li>')
      .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
      .replace(/\n/g, '<br>');
  };

  // Экспорт для модульных систем
  if (typeof module !== 'undefined') module.exports = Z;
})();