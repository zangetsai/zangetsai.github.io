/**
 * ZangetsAi API — Cloudflare Worker + D1.
 *
 * Endpoints (all JSON, CORS-restricted to the site origin):
 *   GET  /api/health
 *   POST /api/auth/register      { name, email, password }
 *   POST /api/auth/login         { email, password }
 *   GET  /api/auth/me            Authorization: Bearer <token>
 *   POST /api/auth/logout        Authorization: Bearer <token>
 *   POST /api/dashboard/plan     { plan }            (auth)
 *   POST /api/dashboard/api-key                      (auth)
 *   POST /api/contact            { name, email, topic, message }
 */

const PLANS = {
  free: { limits: { requests: 200, tokens: 500000, images: 20 } },
  pro: { limits: { requests: 10000, tokens: 20000000, images: 1000 } },
  ultra: { limits: { requests: 100000, tokens: 200000000, images: 10000 } },
};

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;
const MAX_BODY_CHARS = 20000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_ALLOWED_ORIGINS = [
  "https://zangetsai.github.io",
  "http://127.0.0.1:8765",
  "http://localhost:8765",
].join(",");

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const enc = new TextEncoder();

function bytesToB64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(value) {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64Url(bytes) {
  return bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

function randomHex(bytes = 20) {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

function generateApiKey() {
  return `zg_live_${randomHex(20)}`;
}

async function sha256B64(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return bytesToB64(new Uint8Array(digest));
}

async function hashPassword(password, saltB64) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: b64ToBytes(saltB64), iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}

function timingSafeEqual(a, b) {
  const left = enc.encode(String(a));
  const right = enc.encode(String(b));
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

function getAllowedOrigins(env) {
  const raw = (env && env.ALLOWED_ORIGINS) || DEFAULT_ALLOWED_ORIGINS;
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const headers = { Vary: "Origin" };
  if (origin && getAllowedOrigins(env).includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function json(data, status, request, env, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(request, env),
      ...(extraHeaders || {}),
    },
  });
}

function fail(message, status, request, env) {
  return json({ error: message }, status || 400, request, env);
}

async function readJson(request) {
  const text = await request.text();
  if (!text || text.length > MAX_BODY_CHARS) return null;
  try {
    const data = JSON.parse(text);
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch (err) {
    return null;
  }
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function rowToUser(row) {
  const plan = PLANS[row.plan] ? row.plan : "free";
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    plan,
    apiKey: row.api_key,
    createdAt: row.created_at,
    usage: {
      requests: Number(row.usage_requests) || 0,
      tokens: Number(row.usage_tokens) || 0,
      images: Number(row.usage_images) || 0,
    },
  };
}

function jitter(limit, minRatio, maxRatio) {
  return Math.round(limit * (minRatio + Math.random() * (maxRatio - minRatio)));
}

/* ------------------------------------------------------------------ */
/* Database helpers                                                    */
/* ------------------------------------------------------------------ */

async function getAuth(request, env) {
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header);
  if (!match) return null;
  const tokenHash = await sha256B64(match[1]);
  const now = Date.now();
  const row = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  )
    .bind(tokenHash, now)
    .first();
  if (!row) return null;
  return { row, tokenHash };
}

async function createSession(env, userId) {
  const token = bytesToB64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256B64(token);
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  )
    .bind(tokenHash, userId, now, now + SESSION_TTL_MS)
    .run();
  // Housekeeping: drop expired sessions opportunistically.
  try {
    await env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
  } catch (err) {
    /* ignore cleanup errors */
  }
  return token;
}

async function ensureApiKey(env, row) {
  if (row.api_key) return row;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const key = generateApiKey();
    try {
      await env.DB.prepare("UPDATE users SET api_key = ? WHERE id = ?").bind(key, row.id).run();
      return { ...row, api_key: key };
    } catch (err) {
      if (attempt === 4) throw err;
    }
  }
  return row;
}

async function getUserById(env, id) {
  return env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
}

/* ------------------------------------------------------------------ */
/* Route handlers                                                      */
/* ------------------------------------------------------------------ */

async function handleHealth(request, env) {
  await env.DB.prepare("SELECT 1 AS ok").first();
  return json({ ok: true, service: "zangetsai-api", time: Date.now() }, 200, request, env);
}

async function handleRegister(request, env) {
  const body = await readJson(request);
  if (!body) return fail("Некорректный запрос.", 400, request, env);
  const name = String(body.name || "").trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");

  if (name.length < 2 || name.length > 80) {
    return fail("Укажите имя (минимум 2 символа).", 400, request, env);
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return fail("Укажите корректный email.", 400, request, env);
  }
  if (password.length < 6 || password.length > 128) {
    return fail("Пароль должен содержать минимум 6 символов.", 400, request, env);
  }

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE")
    .bind(email)
    .first();
  if (existing) return fail("Аккаунт с таким email уже зарегистрирован. Попробуйте войти.", 409, request, env);

  const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(password, salt);
  const id = `u_${crypto.randomUUID()}`;
  const apiKey = generateApiKey();
  const now = Date.now();

  try {
    await env.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, password_salt, plan, api_key, usage_requests, usage_tokens, usage_images, created_at)
       VALUES (?, ?, ?, ?, ?, 'free', ?, 34, 68400, 3, ?)`
    )
      .bind(id, name, email, passwordHash, salt, apiKey, now)
      .run();
  } catch (err) {
    // Unique email/API key conflict (race).
    return fail("Аккаунт с таким email уже зарегистрирован. Попробуйте войти.", 409, request, env);
  }

  const token = await createSession(env, id);
  const row = await getUserById(env, id);
  return json({ token, user: rowToUser(row) }, 201, request, env);
}

async function handleLogin(request, env) {
  const body = await readJson(request);
  if (!body) return fail("Некорректный запрос.", 400, request, env);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  if (!EMAIL_RE.test(email) || !password) {
    return fail("Введите email и пароль.", 400, request, env);
  }

  let row = await env.DB.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").bind(email).first();
  let ok = false;
  if (row) {
    const hash = await hashPassword(password, row.password_salt);
    ok = timingSafeEqual(hash, row.password_hash);
  } else {
    // Keep timing similar for unknown emails.
    await hashPassword(password, "AAAAAAAAAAAAAAAAAAAAAA==");
  }
  if (!row || !ok) {
    return fail("Неверный email или пароль. Проверьте данные и попробуйте снова.", 401, request, env);
  }

  row = await ensureApiKey(env, row);
  const token = await createSession(env, row.id);
  return json({ token, user: rowToUser(row) }, 200, request, env);
}

async function handleMe(request, env) {
  const auth = await getAuth(request, env);
  if (!auth) return fail("Сессия не найдена или истекла. Войдите снова.", 401, request, env);
  const row = await ensureApiKey(env, auth.row);
  return json({ user: rowToUser(row) }, 200, request, env);
}

async function handleLogout(request, env) {
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header);
  if (match) {
    const tokenHash = await sha256B64(match[1]);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return json({ ok: true }, 200, request, env);
}

async function handleSetPlan(request, env) {
  const auth = await getAuth(request, env);
  if (!auth) return fail("Требуется вход в аккаунт.", 401, request, env);
  const body = await readJson(request);
  if (!body) return fail("Некорректный запрос.", 400, request, env);
  const planKey = String(body.plan || "");
  const plan = PLANS[planKey];
  if (!plan) return fail("Неизвестный тариф.", 400, request, env);

  const limits = plan.limits;
  const usage = {
    requests: jitter(limits.requests, 0.14, 0.3),
    tokens: jitter(limits.tokens, 0.1, 0.28),
    images: jitter(limits.images, 0.12, 0.26),
  };
  await env.DB.prepare(
    "UPDATE users SET plan = ?, usage_requests = ?, usage_tokens = ?, usage_images = ? WHERE id = ?"
  )
    .bind(planKey, usage.requests, usage.tokens, usage.images, auth.row.id)
    .run();
  const row = await getUserById(env, auth.row.id);
  return json({ user: rowToUser(row) }, 200, request, env);
}

async function handleRegenApiKey(request, env) {
  const auth = await getAuth(request, env);
  if (!auth) return fail("Требуется вход в аккаунт.", 401, request, env);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const key = generateApiKey();
    try {
      await env.DB.prepare("UPDATE users SET api_key = ? WHERE id = ?").bind(key, auth.row.id).run();
      const row = await getUserById(env, auth.row.id);
      return json({ user: rowToUser(row) }, 200, request, env);
    } catch (err) {
      if (attempt === 4) throw err;
    }
  }
  return fail("Не удалось создать ключ. Попробуйте ещё раз.", 500, request, env);
}

async function handleContact(request, env) {
  const body = await readJson(request);
  if (!body) return fail("Некорректный запрос.", 400, request, env);
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim();
  const topic = String(body.topic || "").trim();
  const message = String(body.message || "").trim();

  if (name.length < 2 || name.length > 80) return fail("Укажите имя (минимум 2 символа).", 400, request, env);
  if (!EMAIL_RE.test(email) || email.length > 254) return fail("Укажите корректный email для ответа.", 400, request, env);
  if (!topic || topic.length > 120) return fail("Выберите тему обращения.", 400, request, env);
  if (message.length < 10 || message.length > 5000) {
    return fail("Опишите вопрос подробнее — минимум 10 символов.", 400, request, env);
  }

  const id = `m_${crypto.randomUUID()}`;
  const now = Date.now();
  await env.DB.prepare("INSERT INTO messages (id, name, email, topic, message, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, name, email, topic, message, now)
    .run();
  return json({ ok: true, id, createdAt: now }, 201, request, env);
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get("Origin");
    const allowedOrigins = getAllowedOrigins(env);

    // Reject browser requests from foreign origins outright.
    if (origin && !allowedOrigins.includes(origin)) {
      return new Response(JSON.stringify({ error: "Origin not allowed." }), {
        status: 403,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          Vary: "Origin",
        },
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...corsHeaders(request, env), "Cache-Control": "no-store" } });
    }

    try {
      if (request.method === "GET" && path === "/api/health") return await handleHealth(request, env);
      if (request.method === "POST" && path === "/api/auth/register") return await handleRegister(request, env);
      if (request.method === "POST" && path === "/api/auth/login") return await handleLogin(request, env);
      if (request.method === "GET" && path === "/api/auth/me") return await handleMe(request, env);
      if (request.method === "POST" && path === "/api/auth/logout") return await handleLogout(request, env);
      if (request.method === "POST" && path === "/api/dashboard/plan") return await handleSetPlan(request, env);
      if (request.method === "POST" && path === "/api/dashboard/api-key") return await handleRegenApiKey(request, env);
      if (request.method === "POST" && path === "/api/contact") return await handleContact(request, env);

      return fail("Метод или путь не найдены.", 404, request, env);
    } catch (err) {
      console.error("ZangetsAi API error:", err && err.stack ? err.stack : err);
      return fail("Внутренняя ошибка сервера. Попробуйте ещё раз чуть позже.", 500, request, env);
    }
  },
};
