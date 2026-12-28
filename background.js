// Übernimmt den Browserverlauf ins eigene Archiv und führt Löschungen aus.
importScripts("db.js");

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

// overlap: so weit wird vor den letzten Abgleich zurückgeschaut (späte Titel, Besuche von anderen Geräten).
async function sync(overlap = 10 * MINUTE) {
  const started = Date.now();
  const from = Math.max(0, (await DB.meta("lastSync") ?? 0) - overlap);
  const own = chrome.runtime.getURL("");
  const pages = (await chrome.history.search({ text: "", startTime: from, maxResults: 1000000 }))
    .filter(page => !page.url.startsWith(own));
  let changed = 0;
  await inChunks(pages, 50, async chunk => {
    const found = await Promise.all(chunk.map(async page =>
      (await chrome.history.getVisits({ url: page.url }))
        .filter(visit => visit.visitTime >= from && isPage(visit))
        .map(visit => ({ t: visit.visitTime, url: page.url, title: page.title || "" }))));
    changed += await DB.save(found.flat());
  });
  await DB.setMeta("lastSync", started);
  return changed;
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
}

// Führt vorgemerkte Löschungen aus, deren Frist zum Rückgängigmachen vorbei ist (oder die mit dieser id).
async function flush(id) {
  for (const entry of await DB.pending()) {
    if (entry.id !== id && entry.due > Date.now()) continue;
    try { await removeVisits(entry.keys); }
    finally { await DB.dropPending(entry.id); }
  }
}

const deep = async () => { await flush(); await reconcile(); await sync(14 * DAY); };

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("sync", { periodInMinutes: 360 });
  run(() => sync());
});
chrome.runtime.onStartup.addListener(() => run(deep));
chrome.alarms.onAlarm.addListener(() => run(deep));

let waiting = false;
chrome.history.onVisitRemoved.addListener(({ allHistory }) => {
  if (allHistory) return void run(() => DB.clear());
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
  };
  if (!Object.hasOwn(jobs, message.type)) return;
  run(jobs[message.type]).then(value => reply({ value }), error => reply({ error: error.message }));
  return true;
});
