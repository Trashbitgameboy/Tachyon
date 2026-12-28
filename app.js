const $ = id => document.getElementById(id);
const t = I18n.t;
const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = (date, plus = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + plus);
const month = (date, plus = 0) => new Date(date.getFullYear(), date.getMonth() + plus, 1);

const PAGE = 100;       // Zeilen je Ebene, bevor "Weitere anzeigen" kommt
const MAX_ROWS = 1500;  // danach bleiben Zweige beim Aufklappen zu
const UNDO_MS = 7000;

const formats = new Map();
const f = (date, options) => {
  const key = JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(I18n.locale, options));
  return formats.get(key).format(date);
};
const LONG = { day: "numeric", month: "long", year: "numeric" };
const clock = ms => f(ms, { hour: "2-digit", minute: "2-digit" });
const number = n => n.toLocaleString(I18n.locale);
const visitsText = n => n === 1 ? t("visitOne") : t("visitMany", number(n));

I18n.apply();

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

const initialQuery = new URLSearchParams(location.search).get("q")?.trim() || "";
let query = initialQuery;
let compiledQuery = Tree.compileQuery(query);
if (initialQuery) {
  $("q").value = initialQuery;
  view.range = "0";
}

let selected = day(new Date()), shownMonth = month(selected), customRange = null;
let loaded = [], shown = [], root = Tree.build([]), first = null, importing = false;
let nodes = new Map(), rows = 0, monthCounts = new Map();
const open = new Set(), shut = new Set(), timesOpen = new Set(), limits = new Map();
const isOpen = key => query ? !shut.has(key) : open.has(key);

/* ---------- Daten ---------- */

const bounds = () => {
  if (customRange) return [+customRange.from, +day(customRange.to, 1)];
  const days = Number(view.range);
  return days ? [+day(selected, 1 - days), +day(selected, 1)] : [0, Infinity];
};

let explicit = Settings.matcher();
let ignored = Settings.ignoreMatcher();
let treeOpts = Settings.treeOptions();
Settings.onChange = () => {
  explicit = Settings.matcher();
  ignored = Settings.ignoreMatcher();
  treeOpts = Settings.treeOptions();
  load();
};

let monthTicket = 0;
async function loadMonthCounts() {
  const ticket = ++monthTicket;
  const from = +shownMonth, to = +month(shownMonth, 1);
  const keys = await DB.keysInRange(from, to);
  if (ticket !== monthTicket) return;
  const counts = new Map();
  for (const [ts] of keys) {
    const d = new Date(ts).getDate();
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  monthCounts = counts;
  drawCalendar();
}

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
      const raw = Tree.split(visit.url);
      const grouped = Tree.split(visit.url, treeOpts);
      const text = `${raw.host}/${raw.parts.join("/")} ${visit.url} ${visit.title}`.toLowerCase();
      const matchInput = { host: raw.host, parts: raw.parts, text };
      return {
        ...visit,
        host: grouped.host,
        parts: grouped.parts,
        rawHost: raw.host,
        text,
        explicit: explicit(matchInput),
        ignored: ignored(matchInput),
      };
    });
  render();
  loadMonthCounts();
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
    toast(t("syncFailed", error.message));
  }
}

/* ---------- Anzeige ---------- */

function mark(text) {
  const terms = compiledQuery.terms;
  if (!terms.length) return esc(text);
  const lower = text.toLowerCase();
  const spans = [];
  for (const term of terms) {
    let at = 0;
    while ((at = lower.indexOf(term, at)) >= 0) {
      spans.push([at, at + term.length]);
      at += term.length;
    }
  }
  if (!spans.length) return esc(text);
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const span of spans) {
    if (!merged.length || span[0] > merged.at(-1)[1]) merged.push([...span]);
    else merged.at(-1)[1] = Math.max(merged.at(-1)[1], span[1]);
  }
  let out = "", pos = 0;
  for (const [start, end] of merged) {
    out += `${esc(text.slice(pos, start))}<mark>${esc(text.slice(start, end))}</mark>`;
    pos = end;
  }
  return out + esc(text.slice(pos));
}

const when = ms => ms >= +day(new Date()) ? clock(ms)
  : f(ms, new Date(ms).getFullYear() === new Date().getFullYear()
    ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "2-digit", year: "numeric" }).replace(", ", " ");

const whenFull = ms => f(ms, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(", ", " ");

// Icon aus dem lokalen Speicher des Browsers; unbekannte Seiten bekommen dessen Standardsymbol
const icon = url => `<img class="ico" src="/_favicon/?pageUrl=${esc(encodeURIComponent(url))}&size=32" alt="" loading="lazy">`;

const link = (visit, small) => {
  const label = `${mark(visit.title || small)}`;
  const text = /^https?:/i.test(visit.url) ? `<a href="${esc(visit.url)}">${label}</a>` : label;
  return `<span class="txt">${text}${visit.title ? `<small>${mark(small)}</small>` : ""}</span>`;
};

const uniqueUrls = visits => {
  const urls = [], seen = new Set();
  for (const v of visits) {
    if (/^https?:/i.test(v.url) && !seen.has(v.url)) { seen.add(v.url); urls.push(v.url); }
  }
  return urls;
};

function listNodes(parent, level) {
  const kids = Tree.order(parent, view.sort);
  const limit = limits.get(parent.key) ?? PAGE;
  const more = kids.length > limit
    ? `<button class="more" data-more="${esc(parent.key)}">${esc(t("showMore", number(kids.length - limit)))}</button>` : "";
  return kids.slice(0, limit).map(kid => drawNode(kid, level, parent.name)).join("") + more;
}

function drawVisitTimes(node) {
  return `<div class="times">${node.own.map((visit, i) => {
    const k = `t:${node.key}:${i}`;
    nodes.set(k, [visit]);
    const title = visit.title && visit.title !== node.own[0].title ? `<span class="txt"><small>${esc(visit.title)}</small></span>` : '<span class="txt"></span>';
    return `<div class="row"><div class="main"><span class="t">${whenFull(visit.t)}</span>${title}</div><button class="del" data-del="${esc(k)}" aria-label="${esc(t("deleteVisitAria"))}" title="${esc(t("deleteVisitTitle"))}">×</button></div>`;
  }).join("")}</div>`;
}

function drawNode(node, level, parentName = "") {
  rows++;
  nodes.set(node.key, node.visits);
  const key = esc(node.key), has = node.kids.size > 0;
  const expanded = has && isOpen(node.key) && rows < MAX_ROWS;
  const isSubdomain = level === 1 && treeOpts.groupSubdomains && parentName && node.name.endsWith(`.${parentName}`);
  const path = level && !isSubdomain && !/^[/?#]/.test(node.name) ? `/${node.name}` : node.name;
  const toggle = `data-open="${key}" aria-expanded="${expanded}"`;
  const arrow = has ? `<button class="arr" ${toggle} aria-label="${esc(t("toggleAria", path))}">›</button>` : '<span class="arr"></span>';
  const label = node.own.length ? link(node.own[0], path)
    : `<button class="toggle ${level ? "fold" : ""}" ${toggle}>${level ? "" : icon(node.visits[0].url)}<span class="txt">${mark(path)}</span></button>`;

  const hasMultiOwn = node.own.length > 1;
  const showTimes = hasMultiOwn && timesOpen.has(node.key);
  const countEl = hasMultiOwn
    ? `<button class="n" data-times="${key}" aria-expanded="${showTimes}" title="${esc(t("showTimesTitle", visitsText(node.own.length)))}">${number(node.visits.length)}×</button>`
    : `<span class="n" title="${esc(visitsText(node.visits.length))}">${number(node.visits.length)}×</span>`;

  const urls = uniqueUrls(node.visits);
  const openTabsBtn = urls.length > 1
    ? `<button class="open-tabs" data-tabs="${key}" aria-label="${esc(t("openTabsTitle", number(urls.length)))}" title="${esc(t("openTabsTitle", number(urls.length)))}">↗</button>` : "";

  return `<div class="${level ? "" : "dom "}${expanded ? "open" : ""}"${level ? "" : ` style="--n:${Settings.hue(node.name)}"`}>
    <div class="row">${arrow}<div class="main">${label}<span class="t">${when(node.visits[0].t)}</span>${countEl}</div>${openTabsBtn}<button class="del" data-del="${key}" aria-label="${esc(t("deleteAria", path))}" title="${esc(t("deleteVisitsTitle", visitsText(node.visits.length)))}">×</button></div>
    ${showTimes ? drawVisitTimes(node) : ""}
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
    const path = visit.host + visit.parts.map((part, idx) => {
      if (idx === 0 && treeOpts.groupSubdomains && part.endsWith(`.${visit.host}`)) return ` (${part})`;
      return /^[/?#]/.test(part) ? part : `/${part}`;
    }).join("");
    html += `<div class="row"><span class="t">${clock(visit.t)}</span><div class="main">${icon(visit.url)}${link(visit, path)}</div><button class="del" data-del="#${i}" aria-label="${esc(t("deleteVisitAria"))}" title="${esc(t("deleteVisitTitle"))}">×</button></div>`;
  });
  return html + (shown.length > limit ? `<button class="more" data-more="time">${esc(t("showMore", number(shown.length - limit)))}</button>` : "");
}

const heatLevel = count => !count ? 0 : count < 10 ? 1 : count < 40 ? 2 : count < 120 ? 3 : 4;

function drawCalendar() {
  const today = day(new Date()), start = first === null ? today : day(new Date(first));
  const lead = (shownMonth.getDay() + 6) % 7, length = day(month(shownMonth, 1), -1).getDate();
  const days = Number(view.range);
  const rangeStart = customRange ? +customRange.from : days ? +day(selected, 1 - days) : null;
  const rangeEnd = customRange ? +customRange.to : days ? +selected : null;
  const weekdays = t("weekdays").split(",");

  $("mon").textContent = f(shownMonth, { month: "long", year: "numeric" });
  $("cal").innerHTML = weekdays.map(name => `<span>${esc(name)}</span>`).join("")
    + "<span></span>".repeat(lead)
    + Array.from({ length }, (_, i) => {
      const num = i + 1;
      const date = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), num);
      const ts = +date;
      const count = monthCounts.get(num) ?? 0;
      const heat = heatLevel(count);
      const pressed = customRange ? (ts === +customRange.from || ts === +customRange.to) : ts === +selected;
      const inRange = rangeStart !== null && ts >= rangeStart && ts <= rangeEnd;
      const tip = count ? ` title="${esc(t("dayTooltip", f(date, LONG), visitsText(count)))}"` : "";
      return `<button data-day="${num}"${heat ? ` data-heat="${heat}"` : ""}${inRange ? ' class="in-range"' : ""} aria-pressed="${pressed}"${tip} ${date > today || date < start ? "disabled" : ""}>${num}</button>`;
    }).join("");
  $("prev").disabled = shownMonth <= start;
  $("next").disabled = month(shownMonth, 1) > today;
  $("old").textContent = first === null ? "" : t("archiveSince", f(start, LONG));
}

function empty() {
  if (importing) return `<p class="empty">${esc(t("importing"))}</p>`;
  const all = query && (customRange || view.range !== "0")
    ? ` <button class="more" data-everywhere>${esc(t("searchEverywhere"))}</button>` : "";
  return `<p class="empty">${esc(query ? t("nothingFound") : t("noVisits"))}${all}</p>`;
}

function render() {
  shown = loaded.filter(visit => !visit.ignored && (view.safe === "nsfw" || !visit.explicit) && compiledQuery.test(visit));
  root = Tree.build(shown);
  draw();
}

function draw() {
  nodes = new Map();
  rows = 0;
  drawCalendar();
  for (const button of $("mode").children) button.setAttribute("aria-pressed", button.dataset.v === view.mode);
  for (const button of $("range").children) button.setAttribute("aria-pressed", !customRange && button.dataset.v === view.range);
  const safe = view.safe === "sfw";
  $("safe").textContent = safe ? "SFW" : "NSFW";
  $("safe").title = safe ? t("sfwTitle") : t("nsfwTitle");
  $("sort").value = view.sort;
  $("sort").hidden = $("all").hidden = view.mode !== "tree";
  $("all").textContent = anyOpen() ? t("collapseAll") : t("expandAll");

  const days = Number(view.range);
  if (customRange) {
    $("head").textContent = +customRange.from === +customRange.to
      ? f(customRange.from, { weekday: "long", ...LONG })
      : t("rangeSpan", f(customRange.from, { day: "numeric", month: "long" }), f(customRange.to, LONG));
  } else {
    $("head").textContent = days === 1 ? f(selected, { weekday: "long", ...LONG })
      : days ? t("rangeSpan", f(day(selected, 1 - days), { day: "numeric", month: "long" }), f(selected, LONG)) : t("allHistory");
  }
  const siteWord = root.kids.size === 1 ? t("siteOne") : t("siteMany");
  $("count").textContent = t("summaryCount", visitsText(shown.length), number(root.kids.size), siteWord);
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
  query = text.trim();
  compiledQuery = Tree.compileQuery(query);
  shut.clear();
  limits.clear();
  render();
}

function setView(name, value) {
  if (name === "range") customRange = null;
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
  catch (error) { toast(t("deleteFailed", error.message)); }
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
  toast(t("deletedToast", visitsText(keys.length)), true);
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

/* ---------- Export, Backup & Import ---------- */

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const toJson = visits => JSON.stringify(
  visits.map(visit => ({ time: new Date(visit.t).toISOString(), title: visit.title, url: visit.url })),
  null,
  1,
);

const actions = {
  csv() {
    const lines = shown.map(visit => [new Date(visit.t).toLocaleString("sv-SE"), visit.title, visit.url].map(Tree.cell).join(";"));
    download("tachyon-verlauf.csv", "text/csv", `\uFEFF${["Zeit;Titel;Adresse", ...lines].join("\r\n")}`);
  },
  json() {
    download("tachyon-verlauf.json", "application/json", toJson(shown));
  },
  delete() {
    if (shown.length && confirm(t("deleteConfirm", visitsText(shown.length)))) remove(shown);
  },
};

/* ---------- Archiv-Info, Aufbewahrung & Backup-Dialog ---------- */

let savedRetention = "0";
async function updateArchiveStats() {
  const [total, start, retention, est] = await Promise.all([
    DB.count(),
    DB.first(),
    DB.meta("retentionDays"),
    navigator.storage?.estimate?.().catch(() => null),
  ]);
  savedRetention = String(retention || 0);
  $("retention").value = savedRetention;
  if (!total || start === null) {
    $("archive-stats").textContent = t("archiveEmpty");
    return;
  }
  const since = f(new Date(start), LONG);
  const mb = est?.usage ? (est.usage / (1024 * 1024)).toFixed(1).replace(".", I18n.locale.startsWith("de") ? "," : ".") : null;
  $("archive-stats").textContent = mb
    ? t("archiveStatsSize", visitsText(total), since, mb)
    : t("archiveStats", visitsText(total), since);
}
Settings.onOpen = updateArchiveStats;

$("retention").onchange = async event => {
  const next = Number(event.target.value);
  const prev = Number(savedRetention);
  if (next > 0 && (prev === 0 || next < prev) && !confirm(t("retentionConfirm"))) {
    event.target.value = savedRetention;
    return;
  }
  await DB.setMeta("retentionDays", next);
  savedRetention = String(next);
  if (next > 0) {
    try {
      const removed = await ask({ type: "prune" });
      if (removed) toast(t("prunedToast", visitsText(removed)));
      await load();
    } catch (error) {
      toast(t("deleteFailed", error.message));
    }
  }
  updateArchiveStats();
};

$("backup-export").onclick = async () => {
  const all = (await DB.range()).reverse();
  const stamp = new Date().toISOString().slice(0, 10);
  download(`tachyon-backup-${stamp}.json`, "application/json", toJson(all));
};

$("backup-import").onclick = () => $("import-file").click();
$("import-file").onchange = async event => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.visits) ? raw.visits : null;
    if (!list) throw new Error("JSON-Array erwartet");
    const parsed = [];
    for (const item of list) {
      const url = typeof item?.url === "string" ? item.url.trim() : "";
      const ts = typeof item?.t === "number" ? item.t : Date.parse(item?.time);
      if (!url || !Number.isFinite(ts) || ts <= 0) continue;
      parsed.push({ t: ts, url, title: typeof item.title === "string" ? item.title : "" });
    }
    let added = 0;
    for (let i = 0; i < parsed.length; i += 500) added += await DB.save(parsed.slice(i, i + 500));
    await load();
    updateArchiveStats();
    toast(added ? t("importSuccess", visitsText(added)) : t("importNone"));
  } catch (error) {
    toast(t("importFailed", error.message));
  }
};

/* ---------- Bedienung ---------- */

let typing;
$("q").oninput = event => { clearTimeout(typing); typing = setTimeout(() => search(event.target.value), 120); };
for (const group of ["mode", "range"])
  $(group).onclick = event => { const button = event.target.closest("button"); if (button) setView(group, button.dataset.v); };
$("safe").onclick = () => setView("safe", view.safe === "sfw" ? "nsfw" : "sfw");
$("sort").onchange = event => setView("sort", event.target.value);
$("all").onclick = () => setAll(!anyOpen());
$("prev").onclick = () => { shownMonth = month(shownMonth, -1); monthCounts = new Map(); drawCalendar(); loadMonthCounts(); };
$("next").onclick = () => { shownMonth = month(shownMonth, 1); monthCounts = new Map(); drawCalendar(); loadMonthCounts(); };
$("cal").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const clicked = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), Number(button.dataset.day));
  if (event.shiftKey) {
    customRange = clicked >= selected ? { from: selected, to: clicked } : { from: clicked, to: selected };
    limits.clear();
    load();
    return;
  }
  selected = clicked;
  setView("range", view.range === "0" ? "1" : view.range);
};
$("top").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const target = `site:${button.dataset.site}`;
  search($("q").value.trim() === target ? "" : target);
};
$("menu").onclick = event => {
  const button = event.target.closest("button");
  if (button) { $("menu").hidePopover(); actions[button.dataset.do](); }
};
$("list").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { open: key, del, more, times, tabs } = button.dataset;
  if (key !== undefined) {
    const set = query ? shut : open;
    if (!set.delete(key)) set.add(key);
    const index = [...document.querySelectorAll("[data-open]")].filter(item => item.dataset.open === key).indexOf(button);
    draw();
    [...document.querySelectorAll("[data-open]")].filter(item => item.dataset.open === key)[index]?.focus();
  } else if (times !== undefined) {
    if (!timesOpen.delete(times)) timesOpen.add(times);
    draw();
  } else if (tabs !== undefined) {
    const urls = uniqueUrls(nodes.get(tabs) ?? []);
    if (!urls.length) return;
    if (urls.length > 10 && !confirm(t("openTabsConfirm", number(urls.length)))) return;
    for (const url of urls) chrome.tabs.create({ url, active: false });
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
