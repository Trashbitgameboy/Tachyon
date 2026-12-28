// Eigenes Archiv in IndexedDB. Ein Besuch ist { t, url, title }, der Schlüssel ist [t, url].
const DB = (() => {
  const done = tx => new Promise((ok, fail) => {
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
  const get = request => new Promise((ok, fail) => {
    request.onsuccess = () => ok(request.result);
    request.onerror = () => fail(request.error);
  });

  let opening;
  const open = () => opening ??= new Promise((ok, fail) => {
    const request = indexedDB.open("tachyon", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("visits", { keyPath: ["t", "url"] });
      request.result.createObjectStore("meta");
      request.result.createObjectStore("pending", { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = () => ok(request.result);
    request.onerror = () => { opening = null; fail(request.error); };
  });
  const store = async (name, mode = "readonly") => (await open()).transaction(name, mode).objectStore(name);

  return {
    // Alle Besuche mit from <= t < to
    async range(from = 0, to = Infinity) {
      return get((await store("visits")).getAll(IDBKeyRange.bound([from], [to], false, true)));
    },
    async keysInRange(from = 0, to = Infinity) {
      return get((await store("visits")).getAllKeys(IDBKeyRange.bound([from], [to], false, true)));
    },
    async first() {
      const cursor = await get((await store("visits")).openKeyCursor());
      return cursor ? cursor.key[0] : null;
    },
    async count() {
      return get((await store("visits")).count());
    },
    // Entfernt alle Besuche älter als cutoff (t < cutoff)
    async pruneBefore(cutoff) {
      const s = await store("visits", "readwrite");
      const end = done(s.transaction);
      const range = IDBKeyRange.upperBound([cutoff], true);
      const count = await get(s.count(range));
      if (count) s.delete(range);
      await end;
      return count;
    },
    // Speichert neue Besuche und nachgereichte Titel. Liefert die Zahl der Änderungen.
    async save(visits) {
      const s = await store("visits", "readwrite");
      const end = done(s.transaction);
      let changed = 0;
      for (const visit of visits) {
        const request = s.get([visit.t, visit.url]);
        request.onsuccess = () => {
          const old = request.result;
          if (old && (!visit.title || old.title === visit.title)) return;
          s.put(visit);
          changed++;
        };
      }
      await end;
      return changed;
    },
    async remove(keys) {
      const s = await store("visits", "readwrite");
      const end = done(s.transaction);
      for (const key of keys) s.delete(key);
      await end;
    },
    async clear() {
      const s = await store("visits", "readwrite");
      const end = done(s.transaction);
      s.clear();
      await end;
    },
    async meta(key) { return get((await store("meta")).get(key)); },
    async setMeta(key, value) {
      const s = await store("meta", "readwrite");
      const end = done(s.transaction);
      s.put(value, key);
      await end;
    },
    async pending() { return get((await store("pending")).getAll()); },
    async addPending(entry) { return get((await store("pending", "readwrite")).add(entry)); },
    async dropPending(id) {
      const s = await store("pending", "readwrite");
      const end = done(s.transaction);
      s.delete(id);
      await end;
    },
  };
})();
