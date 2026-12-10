"use strict";

const DATA_URL = "data/users.json";
const PAGE_SIZE = 240;

let database = [];
let lastResults = [];
let lastQuery = "";
let visibleCount = PAGE_SIZE;

const $ = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function normalize(value) {
  return String(value == null ? "" : value).toLowerCase().replace(/^@/, "").trim();
}

function digits(value) {
  return String(value == null ? "" : value).replace(/\D+/g, "");
}

function displayName(user) {
  const name = clean(user.name);
  if (name) return name;
  if (user.username) return "@" + clean(user.username);
  if (user.id != null) return "ID " + user.id;
  return "Без имени";
}

function clean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function avatarLetter(user) {
  const source = clean(user.name) || clean(user.username) || String(user.id || "?");
  return source.replace(/^@/, "").charAt(0).toUpperCase() || "?";
}

function userInitialsMarkup(user) {
  // Локальные инициалы: без внешних запросов к t.me и без лишних 404.
  return '<span aria-hidden="true">' + escapeHtml(avatarLetter(user)) + "</span>";
}

function matches(user, query) {
  const q = normalize(query);
  if (!q) return true;

  const qDigits = digits(query);
  const username = normalize(user.username);
  const name = normalize(user.name);
  const phone = normalize(user.phone);
  const phoneDigits = digits(user.phone);

  if (user.id != null && String(user.id) === q) return true;
  if (username && username === q) return true;
  if (qDigits && phoneDigits && phoneDigits.indexOf(qDigits) !== -1) return true;
  if (username && username.indexOf(q) !== -1) return true;
  if (name && name.indexOf(q) !== -1) return true;
  if (phone && phone.indexOf(q) !== -1) return true;

  if (Array.isArray(user.usernames)) {
    for (const item of user.usernames) {
      const v = normalize(item && item.value);
      if (v && (v === q || v.indexOf(q) !== -1)) return true;
    }
  }
  if (Array.isArray(user.names)) {
    for (const item of user.names) {
      const v = normalize(item && item.value);
      if (v && v.indexOf(q) !== -1) return true;
    }
  }
  if (Array.isArray(user.tags)) {
    for (const tag of user.tags) {
      const v = normalize(tag);
      if (v && v.indexOf(q) !== -1) return true;
    }
  }
  if (user.bio && normalize(user.bio).indexOf(q) !== -1) return true;
  return false;
}

function sortUsers(users, mode) {
  const copy = users.slice();
  if (mode === "id") {
    copy.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
    return copy;
  }
  if (mode === "recent") {
    copy.sort((a, b) => {
      const da = String(b.last_seen || b.first_seen || "");
      const db = String(a.last_seen || a.first_seen || "");
      if (da !== db) return da.localeCompare(db);
      return displayName(a).localeCompare(displayName(b), "ru");
    });
    return copy;
  }
  copy.sort((a, b) => displayName(a).localeCompare(displayName(b), "ru", { sensitivity: "base" }));
  return copy;
}

function formatDate(value) {
  const raw = clean(value);
  if (!raw) return "";
  // ISO YYYY-MM-DD
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[3] + "." + m[2] + "." + m[1];
  return raw;
}

function buildMeta(user) {
  const parts = [];
  if (user.id != null) parts.push("<span>ID " + escapeHtml(user.id) + "</span>");
  if (user.phone) parts.push("<span>" + escapeHtml(user.phone) + "</span>");
  if (user.last_seen) parts.push("<span>видели " + escapeHtml(formatDate(user.last_seen)) + "</span>");
  return parts.join("");
}

function renderTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return "";
  return '<div class="tags">' + tags.slice(0, 4).map((tag) => '<span class="tag">' + escapeHtml(tag) + "</span>").join("") + "</div>";
}

function userCardMarkup(user, index) {
  const username = clean(user.username);
  return (
    '<button type="button" class="user-card" data-index="' + index + '">' +
      '<div class="avatar">' + userInitialsMarkup(user) + "</div>" +
      '<div class="user-card-body">' +
        '<span class="user-name">' + escapeHtml(displayName(user)) + "</span>" +
        (username ? '<span class="user-username">@' + escapeHtml(username) + "</span>" : "") +
        '<div class="user-meta">' + buildMeta(user) + "</div>" +
        renderTags(user.tags) +
      "</div>" +
    "</button>"
  );
}

function renderResults(users, query) {
  lastResults = users;
  lastQuery = query;
  const container = $("results");
  const status = $("status");

  if (users.length === 0) {
    status.textContent = query
      ? "Ничего не найдено по запросу «" + query + "»."
      : "В базе пока нет записей.";
    status.className = "status";
    container.innerHTML =
      '<div class="empty-state">' +
        "<b>Пусто</b>" +
        (query
          ? "Попробуйте другой username, ID, имя или часть телефона."
          : "Добавьте записи через admin.html или импортируйте экспорт Telegram.") +
      "</div>";
    return;
  }

  const shown = users.slice(0, visibleCount);
  const label = users.length === 1 ? "запись" : (users.length < 5 ? "записи" : "записей");
  status.textContent = "Показано: " + shown.length + " из " + users.length + " " + label +
    (query ? " по запросу «" + query + "»" : "") + ".";
  status.className = "status";

  let markup = shown.map(userCardMarkup).join("");
  if (users.length > shown.length) {
    markup +=
      '<div class="load-more-wrap">' +
        '<button type="button" class="btn btn-ghost" id="load-more">Показать ещё ' +
          Math.min(PAGE_SIZE, users.length - shown.length) +
        "</button>" +
        '<span class="load-more-hint">Осталось: ' + (users.length - shown.length) + "</span>" +
      "</div>";
  }
  container.innerHTML = markup;
}

function infoItem(label, valueHtml, full) {
  const safeValue = valueHtml || '<span class="muted">—</span>';
  return (
    '<div class="info-item' + (full ? " full" : "") + '">' +
      '<span class="info-label">' + escapeHtml(label) + "</span>" +
      '<div class="info-value">' + safeValue + "</div>" +
    "</div>"
  );
}

function linkify(text) {
  const raw = clean(text);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    return '<a href="' + escapeHtml(raw) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(raw) + "</a>";
  }
  return escapeHtml(raw);
}

function renderHistory(title, rows, currentValue) {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  const current = normalize(currentValue);
  const body = rows.map((row) => {
    const value = clean(row && row.value);
    const period = clean(row && row.period);
    if (!value && !period) return "";
    const isCurrent = current && normalize(value) === current;
    return (
      "<tr>" +
        '<td class="h-value">' + escapeHtml(value || "—") +
          (isCurrent ? '<span class="badge-current">сейчас</span>' : "") +
        "</td>" +
        '<td class="h-period">' + escapeHtml(period || "—") + "</td>" +
      "</tr>"
    );
  }).join("");

  if (!body) return "";
  return (
    '<details class="history-block">' +
      "<summary>" + escapeHtml(title) + "</summary>" +
      '<table class="history-table"><tbody>' + body + "</tbody></table>" +
    "</details>"
  );
}

function profileMarkup(user) {
  const username = clean(user.username);
  const tgLink = username ? "https://t.me/" + encodeURIComponent(username) : null;
  const idLink = user.id != null ? "https://t.me/id" + String(user.id) : null;
  const name = displayName(user);

  const links = Array.isArray(user.links) ? user.links.filter(Boolean) : [];
  const linksHtml = links.length
    ? links.map((link) => '<div>' + linkify(link) + "</div>").join("")
    : "";

  const tags = Array.isArray(user.tags) && user.tags.length
    ? user.tags.map((tag) => '<span class="tag">' + escapeHtml(tag) + "</span>").join(" ")
    : "";

  return (
    '<button type="button" class="modal-close" id="modal-close" aria-label="Закрыть">×</button>' +
    '<div class="profile-head">' +
      '<div class="profile-avatar">' + userInitialsMarkup(user) + "</div>" +
      '<div class="profile-title">' +
        "<h2>" + escapeHtml(name) + "</h2>" +
        (username ? '<div class="profile-username">' + (tgLink ? '<a href="' + escapeHtml(tgLink) + '" target="_blank" rel="noopener noreferrer">@' + escapeHtml(username) + "</a>" : "@" + escapeHtml(username)) + "</div>" : "") +
        '<div class="profile-id">' + (user.id != null ? "ID: " + (idLink ? '<a href="' + escapeHtml(idLink) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(user.id) + "</a>" : escapeHtml(user.id)) : "ID не указан") + "</div>" +
      "</div>" +
    "</div>" +

    '<div class="info-grid">' +
      infoItem("Телефон", user.phone ? escapeHtml(user.phone) : "") +
      infoItem("Имя в контактах", user.saved_as ? escapeHtml(user.saved_as) : "") +
      infoItem("Первый раз видели", user.first_seen ? escapeHtml(formatDate(user.first_seen)) : "") +
      infoItem("Последний раз видели", user.last_seen ? escapeHtml(formatDate(user.last_seen)) : "") +
      infoItem("Био", user.bio ? escapeHtml(user.bio) : "", true) +
      infoItem("Теги", tags, true) +
      infoItem("Ссылки", linksHtml, true) +
      infoItem("Заметки", user.notes ? escapeHtml(user.notes) : "", true) +
    "</div>" +

    renderHistory("История username", user.usernames, user.username) +
    renderHistory("История имён", user.names, user.name)
  );
}

function openUser(index, pushHash) {
  const user = lastResults[index];
  if (!user) return;
  $("modal-card").innerHTML = profileMarkup(user);
  $("modal").classList.remove("hidden");
  document.body.style.overflow = "hidden";

  const closeBtn = $("modal-close");
  if (closeBtn) closeBtn.addEventListener("click", closeModal);

  if (pushHash && user.id != null) {
    const next = "#id=" + encodeURIComponent(String(user.id));
    if (location.hash !== next) history.replaceState(null, "", next);
  }
}

function closeModal() {
  $("modal").classList.add("hidden");
  document.body.style.overflow = "";
  if (location.hash.indexOf("#id=") === 0) {
    history.replaceState(null, "", location.pathname + location.search);
  }
}

function openByHash() {
  const m = location.hash.match(/^#id=(.+)$/);
  if (!m) return;
  const id = decodeURIComponent(m[1]);
  const idx = lastResults.findIndex((u) => String(u.id) === id);
  if (idx !== -1) openUser(idx, false);
}

function updateStats() {
  $("stat-total").textContent = String(database.length);
  const withUsername = database.filter((u) => clean(u.username)).length;
  $("stat-usernames").textContent = String(withUsername);

  const publicCount = database.filter((u) =>
    Array.isArray(u.tags) && u.tags.some((tag) => ["канал", "бот", "channel", "bot"].includes(normalize(tag)))
  ).length;
  $("stat-public").textContent = String(publicCount);

  let latest = "";
  for (const u of database) {
    const d = String(u.last_seen || u.first_seen || "");
    if (d > latest) latest = d;
  }
  $("stat-updated").textContent = latest ? formatDate(latest) : "—";
}

function applySearch() {
  const query = $("search-input").value.trim();
  const sort = $("sort-select").value;
  const filtered = database.filter((user) => matches(user, query));
  visibleCount = PAGE_SIZE;
  renderResults(sortUsers(filtered, sort), query);
  openByHash();
}

async function loadDatabase() {
  const res = await fetch(DATA_URL, { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  if (!data || !Array.isArray(data.users)) throw new Error("Неверный формат data/users.json");
  database = data.users.filter((u) => u && typeof u === "object");
}

document.addEventListener("DOMContentLoaded", async () => {
  const input = $("search-input");
  const searchBtn = $("search-button");
  const clearBtn = $("clear-button");
  const sortSelect = $("sort-select");
  const status = $("status");

  try {
    await loadDatabase();
    updateStats();
    status.textContent = "База загружена: " + database.length + " записей.";
    status.className = "status";
  } catch (err) {
    status.textContent = "Ошибка загрузки базы: " + (err && err.message ? err.message : err);
    status.className = "status error";
    console.error(err);
  }

  applySearch();

  searchBtn.addEventListener("click", applySearch);
  clearBtn.addEventListener("click", () => {
    input.value = "";
    applySearch();
    input.focus();
  });
  input.addEventListener("input", applySearch);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") applySearch();
  });
  sortSelect.addEventListener("change", applySearch);

  $("results").addEventListener("click", (e) => {
    if (e.target.closest("#load-more")) {
      visibleCount += PAGE_SIZE;
      renderResults(lastResults, lastQuery);
      return;
    }
    const btn = e.target.closest("[data-index]");
    if (!btn) return;
    openUser(Number(btn.getAttribute("data-index")), true);
  });

  $("modal").addEventListener("click", (e) => {
    if (e.target.id === "modal") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        input.focus();
      }
    }
  });
});
