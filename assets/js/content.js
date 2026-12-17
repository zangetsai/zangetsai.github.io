// Public pages and the editor use the same text bindings. The static HTML
// supplies the originals, so a missing record or offline database is harmless.
(() => {
  "use strict";

  const page = document.currentScript.dataset.page;
  const email = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/;
  const telegram = /^@[A-Za-z0-9_]{5,32}$/;

  function bindings(doc, name) {
    const fields = [];
    let group = "Первый экран";
    const one = (selector) => doc.querySelector(selector);
    const each = (selector, callback) => doc.querySelectorAll(selector).forEach(callback);

    // Preserve adjacent markup such as icons, gradients and price periods.
    function field(key, label, target, limit = 140, type = "text") {
      const element = typeof target === "string" ? one(target) : target;
      if (!element) return;
      const node = type === "direct"
        ? [...element.childNodes].find((part) => part.nodeType === 3 && part.textContent.trim())
        : element;
      if (!node) return;
      const original = node.textContent.trim();
      const pattern = type === "email" ? email : type === "telegram" ? telegram : null;
      function valid(value) {
        return typeof value === "string" && !!value.trim() && value.length <= limit && (!pattern || pattern.test(value));
      }
      function write(value) {
        if (type === "email") element.href = "mailto:" + value;
        if (type === "telegram") element.href = "https://t.me/" + value.slice(1);
        node.textContent = type === "direct" ? value + " " : value;
        if (element.classList.contains("team-name") || element.matches(".team-card h3")) {
          element.parentElement.querySelector(".team-avatar").textContent = value.split(/\s+/)
            .slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
        }
      }
      fields.push({ key, group, label, original, element, valid, write, limit, type });
    }

    function section(title, key, sectionHead) {
      group = title;
      field(key + "_kicker", "Надпись над заголовком", sectionHead.querySelector(".kicker"), 60);
      field(key + "_title", "Заголовок", sectionHead.querySelector("h2"));
      field(key + "_lead", "Описание", sectionHead.querySelector("p"), 1200);
    }

    function cards(selector, key, title) {
      each(selector, (card, index) => {
        field(`${key}_${index}_title`, `${title} ${index + 1} · заголовок`, card.querySelector("h3"));
        field(`${key}_${index}_text`, `${title} ${index + 1} · текст`, card.querySelector("p"), 1200);
      });
    }

    field("badge", "Надпись над заголовком", ".hero .eyebrow-pill, .page-hero .kicker", 95, "direct");
    field("title", "Начало заголовка", "main h1", 100, "direct");
    field("accent", "Выделенная часть заголовка", "main h1 .grad-text", 90);
    field("lead", "Описание", ".hero-lead, .page-hero p", 1200);
    field("register", "Кнопка регистрации", ".hero-cta button", 50, "direct");
    field("learn", "Вторая кнопка", ".hero-cta a", 50);

    group = "Показатели";
    each(".hero-stat, .stat-card", (stat, index) => {
      field(`stat_${index}`, `Значение ${index + 1}`, stat.querySelector("strong"), 20);
      field(`caption_${index}`, `Подпись ${index + 1}`, stat.querySelector("span"), 65);
    });

    const heads = doc.querySelectorAll(".section-head");
    if (name === "index") {
      group = "Технологии";
      each(".float-chip", (chip, i) => field(`chip_${i}`, `Метка у логотипа ${i + 1}`, chip, 32, "direct"));
      field("tech_title", "Заголовок списка", ".tech-row > span", 80);
      each(".tech-row li", (li, i) => field(`tech_${i}`, `Технология ${i + 1}`, li, 32));
      section("Возможности", "features", heads[0]);
      cards(".feature-card", "feature", "Карточка");
      section("Как это работает", "steps", heads[1]);
      cards(".step-card", "step", "Шаг");
      section("Тарифы", "pricing", heads[2]);
      each(".price-card", (card, index) => {
        const key = ["free", "pro", "ultra"][index];
        group = "Тариф · " + card.querySelector(".price-name").textContent.trim();
        field(key + "_badge", "Отметка", card.querySelector(".price-badge"), 35);
        field(key + "_price", "Цена с валютой", card.querySelector(".price-value"), 24, "direct");
        field(key + "_period", "Период", card.querySelector("small"), 30);
        field(key + "_desc", "Описание", card.querySelector(".price-desc"), 240);
        card.querySelectorAll("li").forEach((li, i) => field(`${key}_item_${i}`, `Пункт ${i + 1}`, li, 140));
        field(key + "_button", "Кнопка", card.querySelector("button"), 50);
      });
    } else if (name === "about") {
      group = "Наша миссия";
      field("mission_name", "Надпись над заголовком", ".about-copy .kicker", 60);
      field("mission_title", "Заголовок", ".about-copy h2");
      each(".about-copy p", (p, i) => field(`mission_text_${i}`, `Абзац ${i + 1}`, p, 1600));
      each(".about-copy li", (li, i) => field(`mission_item_${i}`, `Пункт ${i + 1}`, li, 180));
      section("Ценности", "values", heads[0]);
      cards(".value-card", "value", "Принцип");
      section("История", "history", heads[1]);
      each(".timeline-card", (card, i) => {
        field(`year_${i}`, `Год ${i + 1}`, card.querySelector(".timeline-year"), 20);
        field(`event_${i}`, "Событие", card.querySelector("h3"));
        field(`history_${i}`, "Описание", card.querySelector("p"), 1200);
      });
      section("Команда", "team", heads[2]);
      each(".team-card", (card, i) => {
        field(`name_${i}`, `Имя сотрудника ${i + 1}`, card.querySelector("h3"), 85);
        field(`role_${i}`, "Должность", card.querySelector(".team-role"), 90);
        field(`bio_${i}`, "О сотруднике", card.querySelector("p"), 700);
      });
    } else if (name === "contacts") {
      group = "Контактные данные";
      field("support", "Почта поддержки", '.contact-card a[href^="mailto:support"]', 254, "email");
      field("telegram", "Telegram с @", '.contact-card a[href^="https://t.me/"]', 33, "telegram");
      field("partners", "Почта для сотрудничества", '.contact-card a[href^="mailto:partners"]', 254, "email");
      field("office", "Адрес офиса", ".contact-card p", 240);
      field("footer", "Описание внизу всех страниц", ".footer-brand p", 700);
      group = "Поддержка и форма";
      each(".contact-card h3", (el, i) => field(`contact_${i}`, `Заголовок карточки ${i + 1}`, el, 60));
      each(".contact-note", (note, i) => {
        field(`note_${i}`, `Заголовок заметки ${i + 1}`, note.querySelector("strong"), 90);
        field(`note_text_${i}`, i ? "Текст до ссылки на вопросы" : "Расписание и время ответа", note.querySelector("span"), 800, "direct");
      });
      field("form_title", "Заголовок формы", ".form-card h2", 80);
    } else if (name === "faq") {
      const categories = { account: "Аккаунт", api: "API", billing: "Оплата", security: "Безопасность" };
      each(".faq-item", (item, i) => {
        group = categories[item.dataset.category];
        field(`question_${i}`, `Вопрос ${i + 1}`, item.querySelector(".faq-q span"), 240);
        field(`answer_${i}`, "Ответ", item.querySelector(".faq-a"), 2000);
      });
      group = "Помощь";
      field("help_title", "Заголовок", ".faq-help strong");
      field("help_text", "Описание", ".faq-help span", 500);
      field("help_button", "Кнопка", ".faq-help a", 65);
    }

    group = "Заключительный блок";
    field("cta_title", "Заголовок", ".cta-band h2");
    field("cta_text", "Описание", ".cta-band p", 600);
    each(".cta-actions .btn", (el, i) => field(`cta_${i}`, `Кнопка ${i + 1}`, el, 50));
    return fields;
  }

  function footer(doc, contacts) {
    const address = doc.querySelector(".footer-col--contacts address");
    if (!address) return;
    const link = address.querySelector("a");
    if (email.test(contacts.support)) {
      link.textContent = contacts.support;
      link.href = "mailto:" + contacts.support;
    }
    const [handle, office] = address.querySelectorAll("span");
    if (telegram.test(contacts.telegram)) handle.textContent = "Telegram: " + contacts.telegram;
    if (contacts.office) office.textContent = contacts.office;
    if (contacts.footer) doc.querySelector(".footer-brand p").textContent = contacts.footer;
  }

  async function load(client, name) {
    const { data, error } = await client.from("site_content").select("page,fields,revision,updated_at")
      .in("page", [...new Set([name, "index", "contacts"])]);
    if (error) throw error;
    return Object.fromEntries(data.map((row) => [row.page, row]));
  }

  async function display() {
    const client = await window.zangetsCloud;
    if (!client) return;
    const rows = await load(client, page);
    const values = rows[page]?.fields || {};
    for (const item of bindings(document, page)) {
      if (item.valid(values[item.key])) item.write(values[item.key]);
    }
    footer(document, rows.contacts?.fields || {});
    document.getElementById("faq-search")?.dispatchEvent(new Event("input"));
    return rows.index?.fields;
  }

  window.zangetsContent = { bindings, footer, load };
  if (page) window.zangetsContent.ready = display().catch(() => undefined);
})();
