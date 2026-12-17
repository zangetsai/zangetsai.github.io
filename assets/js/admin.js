(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const content = window.zangetsContent;
  const access = byId("access");
  const email = byId("email");
  const password = byId("password");
  const repeat = byId("repeat");
  const dashboard = byId("dashboard");
  const frame = byId("preview");
  const group = byId("group");
  const page = byId("page");
  const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short" });
  const dateTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" });
  const offline = "Нет связи с сервером. Проверьте подключение и повторите попытку.";
  let client;
  let mode = "login";
  let busy = false;
  let endTime = 0;
  let timer;
  let closed = false;
  let current = null;
  let search = "";
  let pageNumber = 0;

  function message(id, text = "", error = false) {
    const el = byId(id);
    el.textContent = text;
    el.classList.toggle("error", error);
    el.hidden = !text;
  }

  function showAccess(nextMode, text = "", error = false) {
    mode = nextMode;
    const setup = mode === "setup";
    const reset = mode === "reset";
    byId("gate-title").textContent = setup ? "Задайте пароль" : reset ? "Восстановление пароля" : "Вход администратора";
    byId("gate-text").textContent = setup
      ? "Используйте новый пароль длиной от 12 символов. Затем войдите с этим паролем."
      : reset ? "Укажите почту владельца, чтобы получить ссылку для установки пароля."
        : "Войдите с почтой и паролем владельца сайта. Сеанс длится до 30 минут.";
    email.readOnly = setup;
    password.value = repeat.value = "";
    password.minLength = setup ? 12 : 1;
    password.autocomplete = setup ? "new-password" : "current-password";
    password.disabled = byId("password-field").hidden = reset;
    repeat.disabled = byId("repeat-field").hidden = !setup;
    repeat.required = setup;
    byId("submit").textContent = setup ? "Сохранить пароль" : reset ? "Отправить ссылку" : "Войти в панель";
    byId("switch-mode").textContent = mode === "login" ? "Забыли пароль?" : "Вернуться ко входу";
    message("auth-feedback", text, error);
    access.hidden = false;
  }

  async function rpc(action, parameters = {}) {
    const { data, error } = await client.rpc("admin_console", { p_action: action, ...parameters });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      return !error;
    } catch {
      return false;
    }
  }

  async function exit(expired = false) {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    current = null;
    dashboard.remove();
    byId("logout").hidden = true;
    byId("gate").hidden = false;
    byId("gate-text").textContent = "Завершаем сеанс…";
    access.hidden = true;
    const signedOut = await signOut();
    location.replace(location.pathname + (expired ? "?expired" : signedOut ? "" : "?offline"));
  }

  function setExpiry(seconds) {
    if (!Number.isFinite(seconds)) throw new Error("password_login_required");
    endTime = Math.min(endTime || Infinity, Date.now() + seconds * 1000);
  }

  function checkTime() {
    const seconds = Math.ceil((endTime - Date.now()) / 1000);
    if (seconds <= 0) {
      exit(true);
      return;
    }
    byId("clock").textContent = `До выхода ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function isDenied(error) {
    return error.code === "42501" || error.code === "PGRST301" || error.code === "PGRST303" ||
      error.message === "password_login_required" || error.status === 401;
  }

  function authError(error) {
    if (error.status === 429 || error.code === "over_email_send_rate_limit") {
      return "Достигнут лимит попыток. Попробуйте позже.";
    }
    if (mode === "setup") {
      if (error.code === "same_password") return "Новый пароль должен отличаться от текущего.";
      if (error.code === "weak_password") return "Выберите более сложный пароль.";
      return "Не удалось установить пароль. Повторите попытку или запросите новую ссылку через «Забыли пароль?»";
    }
    if (isDenied(error) || error.status === 400 || error.status === 422) {
      return "Проверьте почту и пароль. Доступ есть только у подтверждённого администратора.";
    }
    return offline;
  }

  async function login() {
    const { error } = await client.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
    password.value = "";
    if (error) throw error;
    try {
      const session = await rpc("authorize");
      setExpiry(session.seconds_left);
    } catch (denied) {
      await signOut();
      throw denied;
    }
    access.reset();
    byId("gate").hidden = access.hidden = byId("home").hidden = true;
    dashboard.hidden = byId("logout").hidden = false;
    checkTime();
    timer = setInterval(checkTime, 1000);
    document.addEventListener("visibilitychange", checkTime);
    byId("page-title").focus({ preventScroll: true });
    await run(() => openPage(page.value));
  }

  async function savePassword() {
    if (password.value !== repeat.value) {
      message("auth-feedback", "Пароли не совпадают.", true);
      repeat.focus();
      return;
    }
    if (password.value.trim().length < 12 || new TextEncoder().encode(password.value).length > 72) {
      message("auth-feedback", "Введите от 12 символов до 72 байт. Для длинного пароля используйте латиницу.", true);
      return;
    }
    const { error } = await client.auth.updateUser({ password: password.value });
    if (error) throw error;
    await signOut();
    showAccess("login", "Пароль сохранён. Войдите с новым паролем.");
    password.focus();
  }

  async function sendLink() {
    const { error } = await client.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + "/" });
    if (error) throw error;
    showAccess("login", "Если адрес зарегистрирован, на него придёт ссылка. Проверьте также папку «Спам».");
  }

  access.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (byId("submit").disabled) return;
    byId("submit").disabled = byId("switch-mode").disabled = true;
    message("auth-feedback", "Проверяем…");
    try {
      if (mode === "setup") await savePassword();
      else if (mode === "reset") await sendLink();
      else await login();
    } catch (error) {
      message("auth-feedback", authError(error), true);
    } finally {
      byId("submit").disabled = byId("switch-mode").disabled = false;
    }
  });

  byId("switch-mode").addEventListener("click", async () => {
    if (mode === "setup") {
      access.hidden = true;
      await signOut();
    }
    showAccess(mode === "login" ? "reset" : "login");
  });
  byId("retry").onclick = () => location.reload();

  function feedback(text, error = false) {
    if (closed) return;
    message("feedback", text, error);
    if (text) byId("feedback").scrollIntoView({ block: "nearest" });
  }

  async function run(operation) {
    if (busy || closed) return;
    busy = true;
    dashboard.inert = true;
    dashboard.setAttribute("aria-busy", "true");
    feedback("");
    try {
      await operation();
    } catch (error) {
      if (isDenied(error)) return exit(true);
      const messages = {
        content_changed: "В другой вкладке уже есть новая версия. Скопируйте свои правки и нажмите «Обновить».",
        invalid_content: "Проверьте длину полей. Общий объём текста страницы ограничен 128 КБ.",
        invalid_contact: "Проверьте адреса почты и имя в Telegram.",
        account_changed: "Тариф или статус аккаунта изменился. Обновите список.",
        key_changed: "Ключ уже изменён. Обновите список.",
      };
      feedback(messages[error.message] || offline, true);
    } finally {
      dashboard.inert = false;
      dashboard.removeAttribute("aria-busy");
      busy = false;
    }
  }

  // Only the static template enters the sandbox. Drafts are inserted later as text nodes.
  async function template(name) {
    const url = new URL(name + ".html", location.origin);
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error("template_unavailable");
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    doc.querySelectorAll("script,style,iframe,link:not([rel=stylesheet])").forEach((node) => node.remove());
    doc.querySelectorAll("[style]").forEach((node) => node.removeAttribute("style"));
    doc.querySelectorAll("[data-reveal]").forEach((node) => node.removeAttribute("data-reveal"));
    doc.querySelectorAll(".faq-item").forEach((node) => node.classList.add("is-open"));
    doc.querySelectorAll("a,button,input,select,textarea").forEach((node) => node.inert = true);
    return "<!doctype html>" + doc.documentElement.outerHTML;
  }

  async function openPage(name) {
    const [rows, source] = await Promise.all([content.load(client, name), template(name)]);
    if (closed) return;
    if (!rows[name]) throw new Error("page_unavailable");
    const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
    frame.srcdoc = source;
    await loaded;
    if (closed) return;
    const fields = content.bindings(frame.contentDocument, name);
    const defaults = {};
    for (const field of fields) defaults[field.key] = field.original;
    const row = rows[name];
    current = { name, fields, defaults, row, contacts: rows.contacts.fields, draft: { ...defaults, ...row.fields } };
    page.value = name;
    byId("view-page").href = name + ".html";
    group.replaceChildren();
    const groups = new Set(fields.map((field) => field.group));
    for (const label of groups) group.add(new Option(label, label));
    if (name === "contacts") group.value = "Контактные данные";
    for (const field of fields) {
      const value = current.draft[field.key];
      if (field.valid(value) && value !== field.original) field.write(value);
    }
    content.footer(frame.contentDocument, name === "contacts" ? current.draft : current.contacts);
    showFields();
  }

  function edited(field) {
    return current.draft[field.key] !== (current.row.fields[field.key] ?? field.original);
  }

  function dirty() {
    return !!current && current.fields.some(edited);
  }

  function canDiscard() {
    return !dirty() || confirm("Есть неопубликованные изменения. Отменить их?");
  }

  function status() {
    const count = current.fields.filter(edited).length;
    byId("publish").disabled = byId("undo").disabled = !count;
    byId("revision").classList.toggle("pending", !!count);
    const stamp = current.row.updated_at;
    byId("revision").textContent = count ? `Изменено полей: ${count} · ещё не опубликовано`
      : stamp ? `Опубликовано ${dateTime.format(new Date(stamp))}` : "На сайте исходная версия";
  }

  function focusPreview(item) {
    const doc = frame.contentDocument;
    const bounds = item.element.getBoundingClientRect();
    frame.contentWindow.scrollBy({ top: bounds.top - Math.max(30, (doc.documentElement.clientHeight - bounds.height) / 2), behavior: "instant" });
  }

  function showFields() {
    const fields = current.fields.filter((item) => item.group === group.value);
    byId("fields").replaceChildren();
    let hint = "Выберите поле, чтобы увидеть его на странице. Можно менять несколько блоков до публикации.";
    if (group.value === "Контактные данные") hint = "Почта поддержки, Telegram, адрес и описание внизу сайта обновятся на всех страницах.";
    if (group.value.startsWith("Тариф ·")) hint = "Цена и описание обновятся также в профиле. Пункты списка меняют только текст карточки. Проверьте цены в разделе вопросов.";
    byId("hint").textContent = hint;
    for (const item of fields) {
      const container = document.createElement("div");
      container.className = "field";
      const label = document.createElement("label");
      const input = document.createElement(item.limit >= 200 && item.type !== "email" ? "textarea" : "input");
      label.htmlFor = input.id = "edit-" + item.key;
      label.textContent = item.label;
      if (item.type === "email") input.type = "email";
      input.value = current.draft[item.key];
      input.maxLength = item.limit;
      input.required = true;
      input.autocomplete = "off";
      container.classList.toggle("edited", edited(item));
      input.addEventListener("focus", () => focusPreview(item));
      input.addEventListener("input", () => {
        feedback("");
        input.setCustomValidity("");
        const value = input.value.trim();
        current.draft[item.key] = value;
        if (item.valid(value)) {
          item.write(value);
          if (current.name === "contacts") content.footer(frame.contentDocument, current.draft);
        }
        container.classList.toggle("edited", edited(item));
        status();
      });
      container.append(label, input);
      byId("fields").append(container);
    }
    if (fields.length) focusPreview(fields[0]);
    status();
  }

  function publish() {
    if (!dirty()) return;
    const invalid = current.fields.find((item) => !item.valid(current.draft[item.key]));
    if (invalid) {
      group.value = invalid.group;
      showFields();
      const input = byId("edit-" + invalid.key);
      input.setCustomValidity(invalid.type === "telegram" ? "Укажите @ и от 5 до 32 латинских букв, цифр или знаков _."
        : invalid.type === "email" ? "Укажите корректный email." : "Введите текст.");
      input.reportValidity();
      return;
    }
    if (!confirm(`Опубликовать изменения на странице «${page.selectedOptions[0].text}»? Они станут видны посетителям.`)) return;
    run(async () => {
      const changes = { ...current.row.fields };
      for (const { key, original } of current.fields) {
        if (current.draft[key] === original) delete changes[key];
        else changes[key] = current.draft[key];
      }
      const { data, error } = await client.rpc("publish_content", {
        p_page: current.name, p_revision: current.row.revision, p_fields: changes,
      });
      if (error) throw error;
      if (closed) return;
      setExpiry(data.seconds_left);
      current.row = data;
      status();
      byId("fields").querySelectorAll(".edited").forEach((el) => el.classList.remove("edited"));
      feedback("Изменения опубликованы. Нажмите «Открыть на сайте», чтобы проверить страницу.");
    });
  }

  page.onchange = () => {
    const name = page.value;
    if (current) page.value = current.name;
    if (canDiscard()) run(() => openPage(name));
  };
  group.onchange = showFields;
  byId("publish").onclick = publish;
  byId("undo").onclick = () => {
    if (!canDiscard()) return;
    const previous = group.value;
    run(async () => {
      await openPage(current.name);
      group.value = previous;
      showFields();
    });
  };

  function accountRow(user) {
    const row = byId("account-row").content.firstElementChild.cloneNode(true);
    const find = (selector) => row.querySelector(selector);
    find(".name").textContent = user.display_name || "Без имени";
    find(".self").hidden = !user.self;
    find(".mail").textContent = user.email || "Почта не указана";
    find("time").dateTime = user.created_at;
    find("time").textContent = date.format(new Date(user.created_at));
    find(".verification").textContent = user.confirmed ? "Почта подтверждена" : "Ждёт подтверждения";
    find(".verification").classList.toggle("confirmed", user.confirmed);
    const plan = find("select");
    const save = find(".save");
    plan.value = user.demo_plan || "free";
    plan.disabled = !user.confirmed;
    plan.onchange = () => { save.hidden = plan.value === (user.demo_plan || "free"); };
    save.onclick = () => run(async () => {
      await rpc("plan", { p_user: user.id, p_previous: user.demo_plan, p_plan: plan.value });
      await listUsers();
      feedback("Демотариф сохранён.");
    });
    if (user.key_id) {
      find(".key span").textContent = "Активен";
      find(".revoke").hidden = false;
      find(".revoke").onclick = () => {
        if (!confirm(`Отозвать API-ключ для ${user.email}? Старый ключ сразу перестанет работать.`)) return;
        run(async () => {
          await rpc("revoke", { p_user: user.id, p_key: user.key_id });
          await listUsers();
          feedback("Ключ отозван.");
        });
      };
    }
    return row;
  }

  async function listUsers(number = pageNumber, query = search) {
    const data = await rpc("list", { p_page: number, p_search: query });
    if (closed) return;
    setExpiry(data.seconds_left);
    if (number && !data.users.length) return listUsers(0, query);
    pageNumber = number;
    search = byId("query").value = query;
    for (const key of ["total", "confirmed", "keys"]) byId(key).textContent = String(data[key]);
    byId("accounts").replaceChildren(...data.users.map(accountRow));
    byId("reset").hidden = !search;
    byId("empty").hidden = !!data.users.length;
    const start = pageNumber * data.page_size;
    const end = start + data.users.length;
    byId("range").textContent = data.matches ? `${start + 1}–${end} из ${data.matches}` : "0 из 0";
    byId("prev").disabled = !pageNumber;
    byId("next").disabled = end >= data.matches;
  }

  byId("filter").onsubmit = (event) => {
    event.preventDefault();
    run(() => listUsers(0, byId("query").value.trim()));
  };
  byId("reset").onclick = () => run(() => listUsers(0, ""));
  byId("prev").onclick = () => run(() => listUsers(pageNumber - 1));
  byId("next").onclick = () => run(() => listUsers(pageNumber + 1));
  byId("refresh").onclick = () => {
    if (byId("editor").hidden) run(() => listUsers());
    else if (canDiscard()) run(() => openPage(page.value));
  };

  function section(editor) {
    feedback("");
    byId("show-editor").setAttribute("aria-pressed", String(editor));
    byId("show-users").setAttribute("aria-pressed", String(!editor));
    byId("editor").hidden = !editor;
    byId("users").hidden = editor;
    byId("page-title").textContent = editor ? "Содержимое сайта" : "Пользователи";
    if (!editor) run(() => listUsers());
    else if (!current) run(() => openPage(page.value));
  }
  byId("show-editor").onclick = () => section(true);
  byId("show-users").onclick = () => section(false);
  byId("logout").onclick = () => { if (canDiscard()) exit(); };
  window.addEventListener("beforeunload", (event) => {
    if (!dirty()) return;
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.replace(location.pathname);
  });

  async function start() {
    if (window.self !== window.top) {
      byId("gate-text").textContent = "Откройте панель в отдельной вкладке.";
      return;
    }
    client = await window.zangetsCloud;
    if (!client) {
      byId("gate-text").textContent = offline;
      byId("retry").hidden = false;
      return;
    }
    const { data, error } = await client.auth.getSession();
    const query = new URLSearchParams(location.search);
    history.replaceState(null, "", location.pathname);
    if (error || data.session || window.zangetsPasswordLink) {
      try {
        if (error || !data.session || !window.zangetsPasswordLink) throw new Error("invalid_link");
        await rpc("setup");
        email.value = data.session.user.email;
        showAccess("setup");
      } catch {
        await signOut();
        showAccess("login", "Ссылка недействительна или доступ не подтверждён. Запросите новую через «Забыли пароль?».", true);
      }
      return;
    }
    if (query.has("expired")) showAccess("login", "Сеанс завершён. Войдите снова.");
    else if (query.has("offline")) showAccess("login", "Локальный сеанс закрыт. Подтвердить выход на сервере не удалось.", true);
    else showAccess("login");
  }

  start().catch(() => {
    byId("gate-text").textContent = offline;
    byId("retry").hidden = false;
  });
})();
