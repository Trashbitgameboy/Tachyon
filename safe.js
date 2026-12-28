// Erkennt pornografische Seiten allein an Adresse und Titel, ohne Netzwerkzugriff.
const Safe = (() => {
  const { split } = typeof module !== "undefined" ? require("./tree.js") : Tree;

  // Vorgaben; in den Einstellungen änderbar
  const TERMS = "porn xvideos xnxx xhamster redtube hentai rule34 nsfw sex xxx".split(" ");
  // Ein Eintrag gilt samt Unterdomains und Unterseiten, "xxx" also für alle Adressen auf .xxx
  const SITES = `adult adultfriendfinder.com adulttime.com bangbros.com beeg.com bongacams.com brazzers.com cam4.com
    camsoda.com chaturbate.com clips4sale.com e621.net erome.com f95zone.to fansly.com fapello.com faphouse.com
    hclips.com iafd.com imagefap.com livejasmin.com literotica.com manyvids.com motherless.com mydirtyhobby.com
    mydirtyhobby.de myfreecams.com naughtyamerica.com onlyfans.com realitykings.com redgifs.com sexy
    spankbang.com stripchat.com thisvid.com tnaflix.com tube8.com txxx.com upornia.com xxx`.split(/\s+/);

  const lines = text => [...new Set(text.split("\n").map(line => line.trim().toLowerCase()).filter(Boolean))];
  const plainHost = host => host.toLowerCase().replace(/:\d+$/, "");
  const segments = parts => parts.filter(part => part !== "/").map(part => part.toLowerCase());

  // Liefert eine Prüfung für Besuche mit host, parts und text (Adresse und Titel in Kleinbuchstaben)
  function matcher(terms = TERMS, sites = SITES) {
    // Kurze Begriffe zählen nur als eigener Teil des Website-Namens, sonst träfe "sex" auch essex.ac.uk
    const short = new Set(terms.filter(term => term.length < 4));
    const long = terms.filter(term => term.length >= 4);
    const paths = new Map();
    for (const site of sites) {
      const { host, parts } = split(`http://${site.replace(/^[a-z]+:\/\//, "").replace(/^\*?\./, "")}`);
      const key = plainHost(host);
      paths.set(key, [...(paths.get(key) ?? []), segments(parts)]);
    }
    return ({ host, parts, text }) => {
      const name = plainHost(host), labels = name.split("."), path = segments(parts);
      return name.split(/[.-]/).some(part => short.has(part))
        || long.some(term => text.includes(term))
        || labels.some((_, i) => paths.get(labels.slice(i).join("."))?.some(want => want.every((part, j) => part === path[j])));
    };
  }
  return { TERMS, SITES, lines, matcher };
})();
if (typeof module !== "undefined") module.exports = Safe;
