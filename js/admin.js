"use strict";

function parseLines(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const sep = line.indexOf("|");
      if (sep === -1) return { value: line, period: "" };
      return {
        value: line.slice(0, sep).trim(),
        period: line.slice(sep + 1).trim(),
      };
    })
    .filter((item) => item.value || item.period);
}

function parseCommas(text) {
  return String(text || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseLinks(text) {
  return String(text || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function val(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || "").trim() : "";
}

function buildUser() {
  const user = {};

  const idRaw = val("f-id");
  if (idRaw) {
    const n = Number(idRaw);
    user.id = Number.isFinite(n) ? n : idRaw;
  }

  const username = val("f-username").replace(/^@/, "");
  if (username) user.username = username;

  const name = val("f-name");
  if (name) user.name = name;

  const phone = val("f-phone");
  if (phone) user.phone = phone;

  const firstSeen = val("f-first_seen");
  if (firstSeen) user.first_seen = firstSeen;

  const lastSeen = val("f-last_seen");
  if (lastSeen) user.last_seen = lastSeen;

  const bio = val("f-bio");
  if (bio) user.bio = bio;

  const tags = parseCommas(val("f-tags"));
  if (tags.length) user.tags = tags;

  const links = parseLinks(val("f-links"));
  if (links.length) user.links = links;

  const notes = val("f-notes");
  if (notes) user.notes = notes;

  const usernames = parseLines(val("f-usernames"));
  if (usernames.length) user.usernames = usernames;

  const names = parseLines(val("f-names"));
  if (names.length) user.names = names;

  return user;
}

function showOutput(text) {
  const output = document.getElementById("output");
  const panel = document.getElementById("output-panel");
  output.textContent = text;
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("add-form");
  const copyBtn = document.getElementById("copy-button");
  const resetBtn = document.getElementById("reset-btn");
  const output = document.getElementById("output");

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = buildUser();
    if (!user.id && !user.username && !user.name && !user.phone) {
      showOutput("// Заполните хотя бы одно поле: ID, username, имя или телефон.");
      return;
    }
    showOutput(JSON.stringify(user, null, 2));
  });

  resetBtn.addEventListener("click", () => {
    document.getElementById("output-panel").classList.add("hidden");
    output.textContent = "";
  });

  copyBtn.addEventListener("click", async () => {
    const text = output.textContent || "";
    if (!text || text.startsWith("//")) return;
    try {
      await navigator.clipboard.writeText(text);
      const old = copyBtn.textContent;
      copyBtn.textContent = "Скопировано";
      setTimeout(() => { copyBtn.textContent = old; }, 1400);
    } catch (_) {
      const range = document.createRange();
      range.selectNodeContents(output);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand("copy");
      sel.removeAllRanges();
    }
  });
});
