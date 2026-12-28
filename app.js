const $ = id => document.getElementById(id);
const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = (date, plus = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + plus);
const month = (date, plus = 0) => new Date(date.getFullYear(), date.getMonth() + plus, 1);

const PAGE = 100;       // Zeilen je Ebene, bevor "Weitere anzeigen" kommt
const MAX_ROWS = 1500;  // danach bleiben Zweige beim Aufklappen zu
const UNDO_MS = 7000;

const formats = new Map();
const f = (date, options) => {
  const key = JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat("de-DE", options));
  return formats.get(key).format(date);
};
const LONG = { day: "numeric", month: "long", year: "numeric" };
const clock = t => f(t, { hour: "2-digit", minute: "2-digit" });
const number = n => n.toLocaleString("de-DE");
const visitsText = n => n === 1 ? "1 Besuch" : `${number(n)} Besuche`;

/* ---------- Zustand ---------- */

const KEY = "tachyon.view";
const view = { mode: "tree", range: "7", sort: "last", safe: "nsfw" };
try {
  const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  if (["tree", "time"].includes(saved.mode)) view.mode = saved.mode;
  if (["1", "7", "30", "0"].includes(saved.range)) view.range = saved.range;
  if (["last", "count", "name"].includes(saved.sort)) view.sort = saved.sort;
  if (["sfw", "nsfw"].includes(saved.safe)) view.safe = saved.safe;
} catch { /* unlesbare Einstellung: Vorgaben behalten */ }

let query = "", selected = day(new Date()), shownMonth = month(selected);
let loaded = [], shown = [], root = Tree.build([]), first = null, importing = false;
let nodes = new Map(), rows = 0;
const open = new Set(), shut = new Set(), limits = new Map();
const isOpen = key => query ? !shut.has(key) : open.has(key);

/* ---------- Daten ---------- */

const bounds = () => {
  const days = Number(view.range);
  return days ? [+day(selected, 1 - days), +day(selected, 1)] : [0, Infinity];
};

let explicit = Settings.matcher();
Settings.onChange = () => {
  explicit = Settings.matcher();
  for (const visit of loaded) visit.explicit = explicit(visit);
  render();
};

let loading = 0;
async function load() {
  const ticket = ++loading;
  const [visits, pending, start] = await Promise.all([DB.range(...bounds()), DB.pending(), DB.first()]);
  if (ticket !== loading) return; // inzwischen wurde ein anderer Zeitraum gewählt
  const hidden = new Set(pending.flatMap(entry => entry.keys.map(key => key.join(" "))));
  first = start;
  loaded = visits.reverse()
    .filter(visit => !hidden.size || !hidden.has(`${visit.t} ${visit.url}`))
    .map(visit => {
      const { host, parts } = Tree.split(visit.url);
      const text = `${host}/${parts.join("/")} ${visit.url} ${visit.title}`.toLowerCase();
      return { ...visit, host, parts, text, explicit: explicit({ host, parts, text }) };
    });
  render();
}

async function ask(message) {
  const answer = await chrome.runtime.sendMessage(message);
  if (answer?.error) throw new Error(answer.error);
  return answer?.value;
}

async function refresh() {
  importing = await DB.meta("lastSync") === undefined;
  await load();
  try {
    const changed = await ask({ type: "sync" });
    if (changed || importing) { importing = false; await load(); }
  } catch (error) {
    importing = false;
    render();
    toast(`Abgleich fehlgeschlagen: ${error.message}`);
  }
}

/* ---------- Anzeige ---------- */

function mark(text) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return esc(text);
  const end = at + query.length;
  return `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, end))}</mark>${esc(text.slice(end))}`;
}

const when = t => t >= +day(new Date()) ? clock(t)
  : f(t, new Date(t).getFullYear() === new Date().getFullYear()
    ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "2-digit", year: "numeric" }).replace(", ", " ");

// Icon aus dem lokalen Speicher des Browsers; unbekannte Seiten bekommen dessen Standardsymbol
const icon = url => `<img class="ico" src="/_favicon/?pageUrl=${esc(encodeURIComponent(url))}&size=32" alt="" loading="lazy">`;

const link = (visit, small) => {
  const label = `${mark(visit.title || small)}`;
  const text = /^https?:/i.test(visit.url) ? `<a href="${esc(visit.url)}">${label}</a>` : label;
  return `<span class="txt">${text}${visit.title ? `<small>${mark(small)}</small>` : ""}</span>`;
};

function listNodes(parent, level) {
  const kids = Tree.order(parent, view.sort);
  const limit = limits.get(parent.key) ?? PAGE;
  const more = kids.length > limit
    ? `<button class="more" data-more="${esc(parent.key)}">Weitere anzeigen (${number(kids.length - limit)})</button>` : "";
  return kids.slice(0, limit).map(kid => drawNode(kid, level)).join("") + more;
}

function drawNode(node, level) {
  rows++;
  nodes.set(node.key, node.visits);
  const key = esc(node.key), has = node.kids.size > 0;
  const expanded = has && isOpen(node.key) && rows < MAX_ROWS;
  const path = level && !/^[/?#]/.test(node.name) ? `/${node.name}` : node.name;
  const toggle = `data-open="${key}" aria-expanded="${expanded}"`;
  const arrow = has ? `<button class="arr" ${toggle} aria-label="${esc(path)} auf- oder zuklappen">›</button>` : '<span class="arr"></span>';
  const label = node.own.length ? link(node.own[0], path)
    : `<button class="toggle ${level ? "fold" : ""}" ${toggle}>${level ? "" : icon(node.visits[0].url)}<span class="txt">${mark(path)}</span></button>`;
  return `<div class="${level ? "" : "dom "}${expanded ? "open" : ""}"${level ? "" : ` style="--n:${Settings.hue(node.name)}"`}>
    <div class="row">${arrow}<div class="main">${label}<span class="t">${when(node.visits[0].t)}</span><span class="n" title="${visitsText(node.visits.length)}">${number(node.visits.length)}×</span></div><button class="del" data-del="${key}" aria-label="${esc(path)} löschen" title="${visitsText(node.visits.length)} im gewählten Zeitraum löschen">×</button></div>
    ${expanded ? `<div class="kids">${listNodes(node, level + 1)}</div>` : ""}</div>`;
}

function drawTimes() {
  const limit = limits.get("time") ?? 300;
  let html = "", current = 0;
  shown.slice(0, limit).forEach((visit, i) => {
    const date = +day(new Date(visit.t));
    if (date !== current) {
      current = date;
      html += `<h2>${f(date, { weekday: "long", ...LONG })}</h2>`;
    }
    nodes.set(`#${i}`, [visit]);
    const path = visit.host + visit.parts.map(part => /^[/?#]/.test(part) ? part : `/${part}`).join("");
    html += `<div class="row"><span class="t">${clock(visit.t)}</span><div class="main">${icon(visit.url)}${link(visit, path)}</div><button class="del" data-del="#${i}" aria-label="Besuch löschen" title="Diesen Besuch löschen">×</button></div>`;
  });
  return html + (shown.length > limit ? `<button class="more" data-more="time">Weitere anzeigen (${number(shown.length - limit)})</button>` : "");
}

function drawCalendar() {
  const today = day(new Date()), start = first === null ? today : day(new Date(first));
  const lead = (shownMonth.getDay() + 6) % 7, length = day(month(shownMonth, 1), -1).getDate();
  $("mon").textContent = f(shownMonth, { month: "long", year: "numeric" });
  $("cal").innerHTML = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(name => `<span>${name}</span>`).join("")
    + "<span></span>".repeat(lead)
    + Array.from({ length }, (_, i) => {
      const date = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), i + 1);
      return `<button data-day="${i + 1}" aria-pressed="${+date === +selected}" ${date > today || date < start ? "disabled" : ""}>${i + 1}</button>`;
    }).join("");
  $("prev").disabled = shownMonth <= start;
  $("next").disabled = month(shownMonth, 1) > today;
  $("old").textContent = first === null ? "" : `Archiv seit ${f(start, LONG)}`;
}

function empty() {
  if (importing) return '<p class="empty">Dein bisheriger Verlauf wird übernommen …</p>';
  const all = query && view.range !== "0" ? ' <button class="more" data-everywhere>Im gesamten Verlauf suchen</button>' : "";
  return `<p class="empty">${query ? "Nichts gefunden." : "Keine Besuche in diesem Zeitraum."}${all}</p>`;
}

function render() {
  shown = loaded.filter(visit => (view.safe === "nsfw" || !visit.explicit) && (!query || visit.text.includes(query)));
  root = Tree.build(shown);
  draw();
}

function draw() {
  nodes = new Map();
  rows = 0;
  drawCalendar();
  for (const group of ["mode", "range"])
    for (const button of $(group).children) button.setAttribute("aria-pressed", button.dataset.v === view[group]);
  const safe = view.safe === "sfw";
  $("safe").textContent = safe ? "SFW" : "NSFW";
  $("safe").title = safe ? "Safe for Work: Pornografische Seiten sind ausgeblendet. Klicken zum Einblenden." : "Not Safe for Work: Alle Seiten sind sichtbar. Klicken, um pornografische auszublenden.";
  $("sort").value = view.sort;
  $("sort").hidden = $("all").hidden = view.mode !== "tree";
  $("all").textContent = anyOpen() ? "Alles zuklappen" : "Alles aufklappen";

  const days = Number(view.range);
  $("head").textContent = days === 1 ? f(selected, { weekday: "long", ...LONG })
    : days ? `${f(day(selected, 1 - days), { day: "numeric", month: "long" })} bis ${f(selected, LONG)}` : "Gesamter Verlauf";
  $("count").textContent = `${visitsText(shown.length)} auf ${number(root.kids.size)} ${root.kids.size === 1 ? "Website" : "Websites"}`;
  $("list").innerHTML = !shown.length ? empty() : view.mode === "tree" ? listNodes(root, 0) : drawTimes();
  $("top").innerHTML = Tree.order(root, "count").slice(0, 5)
    .map(site => `<button class="site" style="--n:${Settings.hue(site.name)}" data-site="${esc(site.name)}" title="${esc(site.name)}">${icon(site.visits[0].url)}<span>${esc(site.name)}</span><b>${number(site.visits.length)}</b></button>`).join("");
}

const anyOpen = () => [...root.kids.values()].some(site => isOpen(site.key));

function setAll(expand) {
  open.clear();
  shut.clear();
  const walk = parent => parent.kids.forEach(kid => {
    if (!kid.kids.size) return;
    if (expand) open.add(kid.key); else shut.add(kid.key);
    walk(kid);
  });
  walk(root);
  draw();
}

function search(text) {
  $("q").value = text;
  query = text.trim().toLowerCase();
  shut.clear();
  limits.clear();
  render();
}

function setView(name, value) {
  view[name] = value;
  localStorage.setItem(KEY, JSON.stringify(view));
  limits.clear();
  if (name === "range") load(); else if (name === "safe") render(); else draw();
}

/* ---------- Löschen mit Rückgängig ---------- */

let pendingId = null, toastTimer;
function toast(text, undo = false) {
  $("msg").textContent = text;
  $("undo").hidden = !undo;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  if (!undo) toastTimer = setTimeout(() => $("toast").hidden = true, 6000);
}

async function finishDelete() {
  const id = pendingId;
  if (id === null) return;
  pendingId = null;
  clearTimeout(toastTimer);
  $("toast").hidden = true;
  try { await ask({ type: "flush", id }); }
  catch (error) { toast(`Löschen fehlgeschlagen: ${error.message}`); }
  await load();
}

async function remove(visits) {
  if (!visits?.length) return;
  const before = finishDelete(); // eine frühere Löschung gilt jetzt als endgültig
  pendingId = null;
  const keys = visits.map(visit => [visit.t, visit.url]);
  const id = await DB.addPending({ keys, due: Date.now() + UNDO_MS });
  await before;
  pendingId = id;
  await load();
  toast(`${visitsText(keys.length)} gelöscht`, true);
  toastTimer = setTimeout(finishDelete, UNDO_MS);
}

$("undo").onclick = async () => {
  const id = pendingId;
  if (id === null) return;
  pendingId = null;
  clearTimeout(toastTimer);
  $("toast").hidden = true;
  await DB.dropPending(id);
  await load();
};
// Beim Schließen übernimmt das Hintergrund-Skript. Die Löschung ist auch in der Datenbank vorgemerkt.
addEventListener("pagehide", () => {
  if (pendingId !== null) chrome.runtime.sendMessage({ type: "flush", id: pendingId }).catch(() => {});
});

/* ---------- Export ---------- */

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const actions = {
  csv() {
    const lines = shown.map(visit => [new Date(visit.t).toLocaleString("sv-SE"), visit.title, visit.url].map(Tree.cell).join(";"));
    download("tachyon-verlauf.csv", "text/csv", `\uFEFF${["Zeit;Titel;Adresse", ...lines].join("\r\n")}`);
  },
  json() {
    const data = shown.map(visit => ({ time: new Date(visit.t).toISOString(), title: visit.title, url: visit.url }));
    download("tachyon-verlauf.json", "application/json", JSON.stringify(data, null, 1));
  },
  delete() {
    if (shown.length && confirm(`${visitsText(shown.length)} aus Tachyon und dem Browserverlauf löschen?`)) remove(shown);
  },
};

/* ---------- Bedienung ---------- */

let typing;
$("q").oninput = event => { clearTimeout(typing); typing = setTimeout(() => search(event.target.value), 120); };
for (const group of ["mode", "range"])
  $(group).onclick = event => { const button = event.target.closest("button"); if (button) setView(group, button.dataset.v); };
$("safe").onclick = () => setView("safe", view.safe === "sfw" ? "nsfw" : "sfw");
$("sort").onchange = event => setView("sort", event.target.value);
$("all").onclick = () => setAll(!anyOpen());
$("prev").onclick = () => { shownMonth = month(shownMonth, -1); drawCalendar(); };
$("next").onclick = () => { shownMonth = month(shownMonth, 1); drawCalendar(); };
$("cal").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  selected = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), Number(button.dataset.day));
  setView("range", view.range === "0" ? "1" : view.range);
};
$("top").onclick = event => {
  const button = event.target.closest("button");
  if (button) search($("q").value === button.dataset.site ? "" : button.dataset.site);
};
$("menu").onclick = event => {
  const button = event.target.closest("button");
  if (button) { $("menu").hidePopover(); actions[button.dataset.do](); }
};
$("list").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { open: key, del, more } = button.dataset;
  if (key !== undefined) {
    const set = query ? shut : open;
    if (!set.delete(key)) set.add(key);
    const index = [...document.querySelectorAll("[data-open]")].filter(item => item.dataset.open === key).indexOf(button);
    draw();
    [...document.querySelectorAll("[data-open]")].filter(item => item.dataset.open === key)[index]?.focus();
  } else if (del !== undefined) {
    remove(nodes.get(del));
  } else if (more !== undefined) {
    limits.set(more, (limits.get(more) ?? (more === "time" ? 300 : PAGE)) + 300);
    draw();
  } else if ("everywhere" in button.dataset) {
    setView("range", "0");
  }
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

refresh();
