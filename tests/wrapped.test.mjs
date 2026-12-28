import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const Wrapped = createRequire(import.meta.url)("../wrapped.js");

const v = (iso, host, path = "/", title = "") => ({
  t: new Date(iso).getTime(),
  host,
  url: `https://${host}${path}`,
  title,
});

test("berechnet Jahreskennzahlen, Top-Sites, Streak und Neuentdeckung", () => {
  const visits = [
    v("2026-03-10T23:10:00", "github.com", "/a", "Repo A"),
    v("2026-03-10T23:20:00", "github.com", "/a", "Repo A"),
    v("2026-03-11T23:15:00", "github.com", "/b", "Repo B"),
    v("2026-03-12T22:45:00", "news.ycombinator.com", "/", "HN"),
    v("2026-03-12T22:50:00", "news.ycombinator.com", "/item?id=1", "HN Item"),
    v("2026-03-12T23:05:00", "news.ycombinator.com", "/item?id=2", "HN Item 2"),
    v("2026-07-01T10:00:00", "wikipedia.org", "/wiki/Tachyon", "Tachyon"),
  ];
  const prevHosts = new Set(["github.com", "wikipedia.org"]);
  const res = Wrapped.analyze(visits, 2026, prevHosts);

  assert.equal(res.total, 7);
  assert.equal(res.uniqueSites, 3);
  assert.equal(res.uniquePages, 6);
  assert.equal(res.activeDays, 4);
  assert.equal(res.streak, 3);
  assert.equal(res.peakMonth, 2); // März (0-basiert)
  assert.equal(res.peakDay.dayKey, "2026-03-12");
  assert.equal(res.peakDay.count, 3);
  assert.equal(res.topPage.url, "https://github.com/a");
  assert.equal(res.topPage.count, 2);
  assert.equal(res.mostLoyal.host, "github.com");
  assert.equal(res.mostLoyal.days, 2);
  assert.equal(res.topDiscovery.host, "news.ycombinator.com");
  assert.equal(res.persona, "nightOwl");
});

test("leeres Jahr liefert sichere Standardwerte", () => {
  const res = Wrapped.analyze([], 2026);
  assert.equal(res.total, 0);
  assert.equal(res.streak, 0);
  assert.equal(res.topSites.length, 0);
  assert.equal(res.peakDay, null);
});
