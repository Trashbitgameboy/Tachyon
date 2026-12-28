// Übernimmt den Browserverlauf ins eigene Archiv, führt Löschungen aus und bedient die Omnibox.
importScripts("db.js", "tree.js", "safe.js");

const MINUTE = 60e3, DAY = 864e5;
// Der Browser vergisst Besuche nach rund 90 Tagen. Nur jüngere dürfen als "vom Nutzer gelöscht" gelten.
const SAFE_AGE = 80 * DAY;

// Alles nacheinander, damit ein Abgleich keine gerade gelöschten Besuche zurückschreibt.
let queue = Promise.resolve();
const run = job => {
  const result = queue.then(job);
  queue = result.catch(error => console.error(error));
  return result;
};

async function inChunks(list, size, job) {
  for (let i = 0; i < list.length; i += size) await job(list.slice(i, i + size));
}

const isPage = visit => !visit.transition.endsWith("_subframe");

async function ignoreMatcher() {
  const cfg = await DB.meta("ignoreConfig");
  if (!cfg?.skipRecord || !cfg.sites?.length) return null;
  return Safe.matcher([], cfg.sites);
}

// overlap: so weit wird vor den letzten Abgleich zurückgeschaut (späte Titel, Besuche von anderen Geräten).
async function sync(overlap = 10 * MINUTE) {
  const started = Date.now();
  const from = Math.max(0, (await DB.meta("lastSync") ?? 0) - overlap);
  const retentionDays = Number(await DB.meta("retentionDays") || 0);
  const cutoff = retentionDays > 0 ? started - retentionDays * DAY : 0;
  const effectiveFrom = Math.max(from, cutoff);
  const own = chrome.runtime.getURL("");
  const ignored = await ignoreMatcher();
  const pages = (await chrome.history.search({ text: "", startTime: effectiveFrom, maxResults: 1000000 }))
    .filter(page => {
      if (page.url.startsWith(own)) return false;
      if (!ignored) return true;
      const { host, parts } = Tree.split(page.url);
      return !ignored({ host, parts, text: `${page.url} ${page.title || ""}`.toLowerCase() });
    });
  let changed = 0;
  await inChunks(pages, 50, async chunk => {
    const found = await Promise.all(chunk.map(async page =>
      (await chrome.history.getVisits({ url: page.url }))
        .filter(visit => visit.visitTime >= effectiveFrom && isPage(visit))
        .map(visit => ({ t: visit.visitTime, url: page.url, title: page.title || "" }))));
    changed += await DB.save(found.flat());
  });
  await DB.setMeta("lastSync", started);
  omniCache = null;
  return changed;
}

async function pruneRetention() {
  const days = Number(await DB.meta("retentionDays") || 0);
  if (days <= 0) return 0;
  const removed = await DB.pruneBefore(Date.now() - days * DAY);
  if (removed) omniCache = null;
  return removed;
}

// Entfernt jüngere Besuche aus dem Archiv, die es im Browserverlauf nicht mehr gibt.
// Liefert die Zahl der entfernten Besuche.
async function reconcile(age = SAFE_AGE) {
  const byUrl = Map.groupBy(await DB.range(Date.now() - age), visit => visit.url);
  let removed = 0;
  await inChunks([...byUrl], 50, async chunk => {
    const gone = await Promise.all(chunk.map(async ([url, visits]) => {
      const times = new Set((await chrome.history.getVisits({ url })).map(visit => visit.visitTime));
      return visits.filter(visit => !times.has(visit.t)).map(visit => [visit.t, url]);
    }));
    await DB.remove(gone.flat());
    removed += gone.flat().length;
  });
  if (removed) omniCache = null;
  return removed;
}

async function removeVisits(keys) {
  const byUrl = Map.groupBy(keys, key => key[1]);
  await inChunks([...byUrl], 20, async chunk => {
    await Promise.all(chunk.map(async ([url, group]) => {
      const times = new Set(group.map(key => key[0]));
      const visits = await chrome.history.getVisits({ url });
      if (visits.length && visits.every(visit => times.has(visit.visitTime))) {
        await chrome.history.deleteUrl({ url });
      } else {
        for (const { visitTime } of visits.filter(visit => times.has(visit.visitTime))) {
          await chrome.history.deleteRange({ startTime: visitTime, endTime: visitTime + 0.001 });
        }
      }
    }));
    await DB.remove(chunk.flatMap(([, group]) => group));
  });
  omniCache = null;
}

// Führt vorgemerkte Löschungen aus, deren Frist zum Rückgängigmachen vorbei ist (oder die mit dieser id).
async function flush(id) {
  for (const entry of await DB.pending()) {
    if (entry.id !== id && entry.due > Date.now()) continue;
    try { await removeVisits(entry.keys); }
    finally { await DB.dropPending(entry.id); }
  }
}

const deep = async () => { await flush(); await pruneRetention(); await reconcile(); await sync(14 * DAY); };

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("sync", { periodInMinutes: 360 });
  run(() => sync());
});
chrome.runtime.onStartup.addListener(() => run(deep));
chrome.alarms.onAlarm.addListener(() => run(deep));

let waiting = false;
chrome.history.onVisitRemoved.addListener(({ allHistory }) => {
  if (allHistory) { omniCache = null; return void run(() => DB.clear()); }
  if (waiting) return;
  waiting = true;
  run(() => { waiting = false; return reconcile(); });
});

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: "history.html" }));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const jobs = {
    // Nicht jede Teillöschung löst onVisitRemoved aus, deshalb den letzten Tag beim Öffnen prüfen.
    sync: async () => { await flush(); return await reconcile(DAY) + await sync(); },
    flush: () => flush(message.id),
    prune: () => pruneRetention(),
  };
  if (!Object.hasOwn(jobs, message.type)) return;
  run(jobs[message.type]).then(value => reply({ value }), error => reply({ error: error.message }));
  return true;
});

/* ---------- Omnibox: "tachyon <suchbegriff>" ---------- */

let omniCache = null, omniCacheAt = 0;
const xmlEsc = text => String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));

function omniHighlight(text, terms) {
  if (!terms.length) return xmlEsc(text);
  const lower = text.toLowerCase();
  const spans = [];
  for (const term of terms) {
    let at = 0;
    while ((at = lower.indexOf(term, at)) >= 0) {
      spans.push([at, at + term.length]);
      at += term.length;
    }
  }
  if (!spans.length) return xmlEsc(text);
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const span of spans) {
    if (!merged.length || span[0] > merged.at(-1)[1]) merged.push([...span]);
    else merged.at(-1)[1] = Math.max(merged.at(-1)[1], span[1]);
  }
  let out = "", pos = 0;
  for (const [start, end] of merged) {
    out += `${xmlEsc(text.slice(pos, start))}<match>${xmlEsc(text.slice(start, end))}</match>`;
    pos = end;
  }
  return out + xmlEsc(text.slice(pos));
}

async function getOmniVisits() {
  if (omniCache && Date.now() - omniCacheAt < 30e3) return omniCache;
  const all = await DB.range();
  omniCache = all.reverse().map(visit => {
    const { host, parts } = Tree.split(visit.url);
    return { ...visit, host, rawHost: host, text: `${host}/${parts.join("/")} ${visit.url} ${visit.title}`.toLowerCase() };
  });
  omniCacheAt = Date.now();
  return omniCache;
}

if (chrome.omnibox) {
  chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
    const trimmed = text.trim();
    const msg = chrome.i18n.getMessage("omniDefault", [trimmed || "…"]) || `In Tachyon suchen: ${trimmed || "…"}`;
    chrome.omnibox.setDefaultSuggestion({ description: xmlEsc(msg) });
    if (!trimmed) return suggest([]);
    const compiled = Tree.compileQuery(trimmed);
    const visits = await getOmniVisits();
    const seen = new Set(), results = [];
    const fmt = new Intl.DateTimeFormat(chrome.i18n.getUILanguage?.() || "de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    for (const visit of visits) {
      if (seen.has(visit.url) || !compiled.test(visit)) continue;
      seen.add(visit.url);
      const label = visit.title || visit.url;
      const date = fmt.format(visit.t);
      results.push({
        content: visit.url,
        description: `${omniHighlight(label, compiled.terms)} <dim>— ${xmlEsc(visit.host)} (${xmlEsc(date)})</dim>`,
      });
      if (results.length >= 6) break;
    }
    suggest(results);
  });

  chrome.omnibox.onInputEntered.addListener((text, disposition) => {
    const trimmed = text.trim();
    const url = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : chrome.runtime.getURL(`history.html${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ""}`);
    if (disposition === "currentTab") chrome.tabs.update({ url });
    else chrome.tabs.create({ url, active: disposition === "newForegroundTab" });
  });
}
