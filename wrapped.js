// Jahresrückblick ("Wrapped"): reine Auswertung und lokaler PNG-Export ohne externe Abhängigkeiten.
const Wrapped = (() => {
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  function longestStreak(dayKeys) {
    if (!dayKeys.size) return 0;
    const sorted = [...dayKeys].sort();
    let best = 1, cur = 1;
    for (let i = 1; i < sorted.length; i++) {
      const a = new Date(`${sorted[i - 1]}T00:00:00`);
      const b = new Date(`${sorted[i]}T00:00:00`);
      const diff = Math.round((b - a) / 864e5);
      if (diff === 1) { cur++; if (cur > best) best = cur; }
      else cur = 1;
    }
    return best;
  }

  function pickPersona({ total, uniqueSites, hours, weekdays, topSites }) {
    if (!total) return "explorer";
    const sumRange = (arr, idxs) => idxs.reduce((s, i) => s + arr[i], 0);
    const night = sumRange(hours, [22, 23, 0, 1, 2, 3, 4]) / total;
    const morning = sumRange(hours, [5, 6, 7, 8, 9]) / total;
    const weekend = (weekdays[5] + weekdays[6]) / total;
    const top3Share = topSites.slice(0, 3).reduce((s, x) => s + x.count, 0) / total;
    const diversity = uniqueSites / Math.max(1, total);

    if (night >= 0.28) return "nightOwl";
    if (morning >= 0.28) return "earlyBird";
    if (weekend >= 0.38) return "weekendSurfer";
    if (top3Share >= 0.52) return "regular";
    if (diversity >= 0.14 || uniqueSites >= 400) return "explorer";
    return "balanced";
  }

  // visits: gefilterte Besuche eines Jahres ({ t, url, title, host })
  // prevHosts: optionales Set von Hosts aus dem Vorjahr für "Größte Neuentdeckung"
  function analyze(visits, year, prevHosts = null) {
    const months = Array(12).fill(0);
    const weekdays = Array(7).fill(0); // 0 = Mo .. 6 = So
    const hours = Array(24).fill(0);
    const bySite = new Map();
    const byUrl = new Map();
    const byDay = new Map();

    for (const v of visits) {
      const d = new Date(v.t);
      months[d.getMonth()]++;
      weekdays[(d.getDay() + 6) % 7]++;
      hours[d.getHours()]++;

      const dk = dayKey(d);
      byDay.set(dk, (byDay.get(dk) ?? 0) + 1);

      let site = bySite.get(v.host);
      if (!site) bySite.set(v.host, site = { host: v.host, count: 0, days: new Set(), sampleUrl: v.url });
      site.count++;
      site.days.add(dk);

      let page = byUrl.get(v.url);
      if (!page) byUrl.set(v.url, page = { url: v.url, title: v.title || "", host: v.host, count: 0, last: v.t });
      page.count++;
      if (v.t >= page.last) { page.last = v.t; if (v.title) page.title = v.title; }
    }

    const total = visits.length;
    const uniqueSites = bySite.size;
    const uniquePages = byUrl.size;
    const activeDays = byDay.size;
    const streak = longestStreak(new Set(byDay.keys()));

    const siteList = [...bySite.values()].map(s => ({
      host: s.host,
      count: s.count,
      days: s.days.size,
      share: total ? s.count / total : 0,
      sampleUrl: s.sampleUrl,
    }));
    const topSites = [...siteList].sort((a, b) => b.count - a.count || a.host.localeCompare(b.host)).slice(0, 10);
    const mostLoyal = [...siteList].sort((a, b) => b.days - a.days || b.count - a.count)[0] ?? null;

    let topDiscovery = null;
    if (prevHosts && prevHosts.size > 0) {
      topDiscovery = [...siteList]
        .filter(s => !prevHosts.has(s.host))
        .sort((a, b) => b.count - a.count)[0] ?? null;
    }

    const topPage = [...byUrl.values()].sort((a, b) => b.count - a.count || b.last - a.last)[0] ?? null;

    let peakDay = null;
    for (const [dk, count] of byDay) {
      if (!peakDay || count > peakDay.count) peakDay = { dayKey: dk, count };
    }

    const peakMonth = months.reduce((best, n, i) => (n > months[best] ? i : best), 0);
    const peakWeekday = weekdays.reduce((best, n, i) => (n > weekdays[best] ? i : best), 0);
    const peakHour = hours.reduce((best, n, i) => (n > hours[best] ? i : best), 0);

    const persona = pickPersona({ total, uniqueSites, hours, weekdays, topSites });

    return {
      year,
      total,
      uniqueSites,
      uniquePages,
      activeDays,
      streak,
      months,
      weekdays,
      hours,
      topSites,
      mostLoyal,
      topDiscovery,
      topPage,
      peakDay,
      peakMonth,
      peakWeekday,
      peakHour,
      persona,
    };
  }

  // Rendert eine kompakte Wrapped-Grafik (1200x900) als PNG-Blob lokal im Browser
  function renderCard(stats, labels) {
    const W = 1200, H = 900;
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const ctx = canvas.getContext("2d");

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#121824");
    bg.addColorStop(1, "#1e2636");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Dezenter Akzent-Glow
    const glow = ctx.createRadialGradient(220, 140, 20, 220, 140, 420);
    glow.addColorStop(0, "rgba(86, 207, 225, 0.20)");
    glow.addColorStop(1, "rgba(86, 207, 225, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(1020, 760, 20, 1020, 760, 400);
    glow2.addColorStop(0, "rgba(139, 92, 246, 0.22)");
    glow2.addColorStop(1, "rgba(139, 92, 246, 0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    const rr = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    };

    // Header
    ctx.fillStyle = "#56CFE1";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(`TACHYON WRAPPED · ${stats.year}`, 64, 78);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "700 48px system-ui, -apple-system, sans-serif";
    ctx.fillText(labels.personaTitle, 64, 134);

    // 4 Kennzahlen-Karten
    const kpis = [
      [labels.totalNum, labels.totalLabel],
      [labels.sitesNum, labels.sitesLabel],
      [labels.daysNum, labels.daysLabel],
      [labels.streakNum, labels.streakLabel],
    ];
    kpis.forEach(([val, lbl], i) => {
      const x = 64 + i * 272;
      rr(x, 168, 252, 112, 16);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 32px system-ui, -apple-system, sans-serif";
      ctx.fillText(val, x + 22, 224);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 16px system-ui, -apple-system, sans-serif";
      ctx.fillText(lbl, x + 22, 256);
    });

    // Links: Top 8 Websites
    rr(64, 310, 620, 520, 20);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.stroke();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(labels.topSitesHeading, 92, 356);

    const maxSite = stats.topSites[0]?.count || 1;
    stats.topSites.slice(0, 8).forEach((site, idx) => {
      const y = 398 + idx * 52;
      ctx.fillStyle = "#64748B";
      ctx.font = "600 17px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${idx + 1}.`, 92, y);

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "500 18px system-ui, -apple-system, sans-serif";
      const name = site.host.length > 28 ? `${site.host.slice(0, 27)}…` : site.host;
      ctx.fillText(name, 130, y);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 16px system-ui, -apple-system, sans-serif";
      const countStr = labels.fmtCount(site.count);
      const cw = ctx.measureText(countStr).width;
      ctx.fillText(countStr, 656 - cw, y);

      const barW = Math.max(8, Math.round((site.count / maxSite) * 526));
      rr(130, y + 10, 526, 8, 4);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();
      rr(130, y + 10, barW, 8, 4);
      const barGrad = ctx.createLinearGradient(130, 0, 656, 0);
      barGrad.addColorStop(0, "#56CFE1");
      barGrad.addColorStop(1, "#8B5CF6");
      ctx.fillStyle = barGrad;
      ctx.fill();
    });

    // Rechts oben: 12 Monate
    rr(708, 310, 428, 256, 20);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.stroke();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(labels.monthsHeading, 736, 354);

    const maxMon = Math.max(1, ...stats.months);
    stats.months.forEach((n, i) => {
      const x = 736 + i * 31.5;
      const h = Math.max(4, Math.round((n / maxMon) * 140));
      rr(x, 518 - h, 20, h, 5);
      ctx.fillStyle = i === stats.peakMonth ? "#56CFE1" : "rgba(148, 163, 184, 0.45)";
      ctx.fill();
      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 12px system-ui, -apple-system, sans-serif";
      ctx.fillText(labels.monthShort[i], x + 1, 542);
    });

    // Rechts unten: Highlights
    rr(708, 590, 428, 240, 20);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.stroke();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(labels.highlightsHeading, 736, 634);

    labels.highlights.slice(0, 3).forEach(([k, v], i) => {
      const y = 674 + i * 52;
      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 14px system-ui, -apple-system, sans-serif";
      ctx.fillText(k, 736, y);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "600 17px system-ui, -apple-system, sans-serif";
      const val = v.length > 36 ? `${v.slice(0, 35)}…` : v;
      ctx.fillText(val, 736, y + 22);
    });

    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }

  return { analyze, renderCard };
})();
if (typeof module !== "undefined") module.exports = Wrapped;
