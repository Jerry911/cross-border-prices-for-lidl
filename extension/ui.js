"use strict";
// Small helpers shared by both cards.
var LidlUi = (() => {
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const t = (key, ...values) => browser.i18n.getMessage(key, values.map(String));

  // Dates, prices and country names follow the language of the texts, so a card never mixes two languages.
  const locale = (() => {
    const texts = t("language");
    const browserLang = browser.i18n.getUILanguage();
    if (browserLang.split("-")[0] === texts) return browserLang;
    return texts === "en" ? "en-GB" : texts;
  })();
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (code) => regions.of(code);
  const money = (v, currency) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(v);
  const inEuros = (r) => (r.currency === "EUR" ? "" : "≈\u00a0") + money(r.eur, "EUR");
  // Shops whose product names are in the reader's language, best first.
  const nameShops = {
    nl: ["BE", "NL"], fr: ["BE", "FR"], de: ["DE"], es: ["ES"], cs: ["CZ", "SK"], sk: ["SK", "CZ"], pl: ["PL"],
  }[t("language")] || [];

  // Difference with the price of the shop being visited, e.g. "-€8.64" or "+€12.00"
  const diff = (r, home) =>
    r.match === "current" || !home || typeof home.eur !== "number" || typeof r.eur !== "number" || Math.abs(r.eur - home.eur) < 0.005
      ? ""
      : new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", signDisplay: "exceptZero" }).format(r.eur - home.eur);

  return { diff, el, t, nameShops, locale, countryName, money, inEuros };
})();
