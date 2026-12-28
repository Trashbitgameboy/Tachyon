// Reine Logik ohne Browser-Schnittstellen: Adressen zerlegen, suchen und als Baum ordnen.
const Tree = (() => {
  const decode = text => { try { return decodeURIComponent(text); } catch { return text; } };

  const TRACKING_EXACT = new Set([
    "fbclid", "gclid", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "ttclid", "twclid",
    "mc_cid", "mc_eid", "igshid", "ref_src", "ref_url", "_hsenc", "_hsmi", "mkt_tok",
    "vero_id", "oly_anon_id", "oly_enc_id", "rb_clickid", "s_cid", "spm",
  ]);
  const isTrackingParam = key => {
    const k = key.toLowerCase();
    return k.startsWith("utm_") || TRACKING_EXACT.has(k);
  };

  // Häufige mehrteilige Endungen für das Bündeln von Subdomains
  const MULTI_TLD = new Set([
    "co.uk", "org.uk", "ac.uk", "gov.uk", "me.uk", "net.uk",
    "com.au", "net.au", "org.au", "edu.au", "gov.au",
    "co.jp", "ne.jp", "or.jp", "ac.jp", "go.jp",
    "com.br", "org.br", "net.br", "gov.br",
    "co.nz", "org.nz", "net.nz", "co.za", "co.in", "org.in", "net.in",
    "com.cn", "net.cn", "org.cn", "co.kr", "com.mx", "com.tr", "com.tw",
    "com.sg", "com.hk", "co.id", "co.il", "com.ar", "com.pl", "com.es",
    "co.at", "co.de",
  ]);

  const isIp = host => /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith("[");

  function baseDomain(host) {
    const [name, port] = host.startsWith("[") ? [host, ""] : host.split(":");
    if (!name || !name.includes(".") || isIp(name)) return host;
    const labels = name.toLowerCase().split(".");
    if (labels.length <= 2) return host;
    const lastTwo = labels.slice(-2).join(".");
    if (MULTI_TLD.has(lastTwo)) {
      if (labels.length <= 3) return host;
      return labels.slice(-3).join(".") + (port ? `:${port}` : "");
    }
    return labels.slice(-2).join(".") + (port ? `:${port}` : "");
  }

  function cleanSearch(search) {
    if (!search || search.length <= 1) return "";
    try {
      const params = new URLSearchParams(search);
      let changed = false;
      for (const key of [...params.keys()]) {
        if (isTrackingParam(key)) { params.delete(key); changed = true; }
      }
      if (!changed) return search;
      const next = params.toString();
      return next ? `?${next}` : "";
    } catch { return search; }
  }

  // { host, parts }: Pfadteile, danach Suchteil und Anker als eigene Blätter
  function split(url, options = {}) {
    let u;
    try { u = new URL(url); } catch { return { host: url, parts: ["/"] }; }
    const rawHost = u.host.replace(/^www\./, "") || u.protocol;
    let host = rawHost;
    const parts = u.pathname.split("/").filter(Boolean).map(decode);
    const search = options.cleanTracking ? cleanSearch(u.search) : u.search;
    const tail = search + u.hash;
    if (tail.length > 1) parts.push(decode(tail));
    if (options.groupSubdomains) {
      const base = baseDomain(rawHost);
      if (base !== rawHost) {
        host = base;
        parts.unshift(rawHost);
      }
    }
    return { host, parts: parts.length ? parts : ["/"] };
  }

  // Suchsyntax: mehrere Begriffe (UND), "exakte Phrase", -ausschluss, site:domain, title:wort
  function parseQuery(raw) {
    const tokens = [];
    const re = /(-?)(?:(site|title):)?(?:"([^"]+)"|(\S+))/gi;
    let m;
    while ((m = re.exec(raw.trim())) !== null) {
      const neg = m[1] === "-";
      const field = (m[2] || "").toLowerCase();
      const value = (m[3] ?? m[4] ?? "").trim().toLowerCase();
      if (value) tokens.push({ neg, field, value });
    }
    return tokens;
  }

  function hostMatches(host, domain) {
    const cleanHost = host.toLowerCase().replace(/:\d+$/, "");
    const cleanDom = domain.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    return cleanHost === cleanDom || cleanHost.endsWith(`.${cleanDom}`);
  }

  function compileQuery(raw) {
    const tokens = parseQuery(raw);
    if (!tokens.length) return { tokens, terms: [], test: () => true };
    const terms = tokens.filter(t => !t.neg && t.field !== "site").map(t => t.value);
    const test = visit => {
      for (const token of tokens) {
        let hit;
        if (token.field === "site") {
          hit = hostMatches(visit.rawHost || visit.host || "", token.value)
            || hostMatches(visit.host || "", token.value);
        } else if (token.field === "title") {
          hit = (visit.title || "").toLowerCase().includes(token.value);
        } else {
          hit = visit.text.includes(token.value);
        }
        if (token.neg ? hit : !hit) return false;
      }
      return true;
    };
    return { tokens, terms, test };
  }

  const node = (key, name) => ({ key, name, kids: new Map(), own: [], visits: [] });
  const child = (parent, name) => {
    let kid = parent.kids.get(name);
    if (!kid) parent.kids.set(name, kid = node(JSON.stringify([parent.key, name]), name));
    return kid;
  };
  const join = (a, b) => a + (/^[?#]/.test(b) ? "" : "/") + b;

  // Ordner ohne eigenen Besuch und mit nur einem Kind verschmelzen mit diesem: /docs/api/history
  function squash(parent, isRoot) {
    for (const [name, first] of parent.kids) {
      let kid = first;
      while (!isRoot && !kid.own.length && kid.kids.size === 1) {
        const [only] = kid.kids.values();
        only.name = join(kid.name, only.name);
        kid = only;
      }
      parent.kids.set(name, kid);
      squash(kid, false);
    }
  }

  // visits: neueste zuerst, jeweils mit host und parts
  function build(visits) {
    const root = node("", "");
    for (const visit of visits) {
      let at = child(root, visit.host);
      at.visits.push(visit);
      for (const part of visit.parts) {
        at = child(at, part);
        at.visits.push(visit);
      }
      at.own.push(visit);
    }
    squash(root, true);
    return root;
  }

  const sorts = {
    last: (a, b) => b.visits[0].t - a.visits[0].t,
    count: (a, b) => b.visits.length - a.visits.length || sorts.last(a, b),
    name: (a, b) => a.name.localeCompare(b.name, "de", { numeric: true }),
  };
  const order = (parent, sort) => [...parent.kids.values()].sort(sorts[sort]);

  // Text für eine CSV-Zelle; führende Formelzeichen werden für Tabellenprogramme entschärft
  const cell = value => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;

  return { split, baseDomain, parseQuery, compileQuery, build, order, cell };
})();
if (typeof module !== "undefined") module.exports = Tree;
