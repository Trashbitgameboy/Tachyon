// Schlanke Hilfsfunktion für chrome.i18n (DE / EN)
const I18n = (() => {
  const api = typeof chrome !== "undefined" && chrome.i18n;
  const locale = api?.getUILanguage?.() || "de-DE";
  const t = (key, ...subs) => api?.getMessage(key, subs.map(String)) || key;
  function apply(root = document) {
    document.documentElement.lang = locale.split("-")[0];
    for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
    for (const el of root.querySelectorAll("[data-i18n-title]")) el.title = t(el.dataset.i18nTitle);
    for (const el of root.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
  }
  return { locale, t, apply };
})();
