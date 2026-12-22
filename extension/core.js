"use strict";
// Firefox calls the extension API "browser", Chrome calls it "chrome".
globalThis.browser ??= globalThis.chrome;

// Pure logic shared by the background script, the content script and the tests.
var LidlCore = (() => {
  const SHOPS = {
    BE: { host: "www.lidl.be", folder: "/c/nl-BE/folders-magazines/s10008101", langs: ["nl", "fr"] },
    FR: { host: "www.lidl.fr", folder: "/c/catalogues-en-ligne/s10017753", langs: ["fr"] },
    ES: { host: "www.lidl.es", folder: "/c/descubre-nuevas-ofertas-cada-semana-folletos-lidl/s10087402", langs: ["es"] },
    DE: { host: "www.lidl.de", folder: "/c/online-prospekte/s10005610", langs: ["de"] },
    NL: { host: "www.lidl.nl", folder: "/c/service-contact-folders/s10008124", langs: ["nl"] },
    CZ: { host: "www.lidl.cz", folder: "/c/akcni-letak/s10008644", langs: ["cs"] },
    SK: { host: "www.lidl.sk", folder: "/c/online-letak/s10008489", langs: ["sk"] },
    PL: { host: "www.lidl.pl", folder: "/c/nasze-gazetki/s10008614", langs: ["pl"] },
  };

  // https://www.lidl.be/p/nl-BE/some-name/p100407117 -> { country, erp, lang }
  function parseProductUrl(href) {
    const url = new URL(href);
    const country = Object.keys(SHOPS).find((c) => SHOPS[c].host === url.hostname);
    const m = url.pathname.match(/^\/p\/(?:([a-z]{2})-[A-Z]{2}\/)?(?:[^/]+\/)?p(\d+)\/?$/);
    if (!country || !m) return null;
    return { country, erp: m[2], lang: m[1] || SHOPS[country].langs[0] };
  }

  const gridboxUrl = (country, lang, erp) =>
    `https://${SHOPS[country].host}/p/api/gridboxes/${country}/${lang}?erpNumbers=${[].concat(erp).map(encodeURIComponent).join(",")}`;

  // Parkside items with a store date, both current and announced
  const dealsUrl = (country, lang) => searchUrl(country, lang, "parkside", 200) + "&store=1";

  const searchUrl = (country, lang, q, size) =>
    `https://${SHOPS[country].host}/q/api/search?` +
    new URLSearchParams({ q, fetchsize: size, locale: `${lang}_${country}`, assortment: country, version: "2.1.0" });

  // Model codes such as "PWD 30 C1", "PAFR 20-Li B2" -> "PWD30C1", "PAFR20LIB2"
  function modelCode(title) {
    const m = (title || "").match(/\b([A-Z]{2,7})[ -]?(\d{1,4})((?:[ -]?Li)?)[ -]?([A-Z]\d)\b/);
    return m ? { key: (m[1] + m[2] + m[3] + m[4]).replace(/[^A-Za-z0-9]/g, "").toUpperCase(), query: m[0] } : null;
  }

  const sharesIan = (a, b) => (a.ians || []).some((i) => (b.ians || []).includes(i));

  function toOffer(country, data, match) {
    const zones = Object.values(data.zones || {}).concat(Object.values(data.regionsPrices || {}));
    const zone = zones.find((z) => z.isDefault) || zones[0] || {};
    const regular = zone.currentPrice || data.price || {};
    const plusInfo = zone.lidlPlusPrice || {};
    const plus = typeof plusInfo.price === "number" ? plusInfo.price : null;
    let price = typeof regular.price === "number" ? regular.price : null;
    // Store offers can carry the Lidl Plus price as the main price; the real one is then the crossed-out price.
    if (plus !== null && (price === null || price === plus)) {
      const full = plusInfo.discount && plusInfo.discount.deletedPrice;
      price = typeof full === "number" ? full : null;
    }
    const url = new URL(data.canonicalUrl || "/", `https://${SHOPS[country].host}`);
    return {
      country,
      match, // "current" | "exact" (same IAN) | "model" (same model code, other IAN)
      title: data.fullTitle || data.title || "",
      url: url.hostname === SHOPS[country].host ? url.href : `https://${SHOPS[country].host}/`,
      price,
      plus,
      currency: regular.currencyCode || plusInfo.currencyCode || "EUR",
      from: !!regular.variantsHaveDifferentPrices,
      available: !!(data.stockAvailability && data.stockAvailability.onlineAvailable),
    };
  }

  // The search engine pads its answers with unrelated items, so never trust rank alone.
  function pick(source, candidates, match) {
    const code = modelCode(source.fullTitle);
    const ok = candidates.filter((c) => {
      if (match === "exact") return sharesIan(source, c);
      const other = modelCode(c.fullTitle);
      return !!code && !!other && code.key === other.key;
    });
    const rank = (c) => [
      c.productId === source.productId ? 0 : 1,
      c.stockAvailability && c.stockAvailability.onlineAvailable ? 0 : 1,
      c.price && typeof c.price.price === "number" ? c.price.price : Infinity,
    ];
    ok.sort((a, b) => {
      const x = rank(a), y = rank(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
      return 0;
    });
    return ok[0] || null;
  }

  // ECB daily file: <Cube currency='CZK' rate='24.500'/> means 1 EUR = 24.500 CZK
  function parseRates(xml) {
    const rates = { EUR: 1 };
    for (const m of xml.matchAll(/currency=["']([A-Z]{3})["']\s+rate=["']([\d.]+)["']/g)) {
      if (Number(m[2]) > 0) rates[m[1]] = Number(m[2]);
    }
    return rates;
  }

  // Adds euro amounts; they stay null when there is no price or no rate.
  function withEuros(offer, rates) {
    const conv = (v) => (typeof v === "number" && rates[offer.currency] ? v / rates[offer.currency] : null);
    return { ...offer, eur: conv(offer.price), plusEur: conv(offer.plus) };
  }

  // Lowest regular price, in euros, among offers that can actually be ordered online.
  function cheapest(offers) {
    const ok = offers.filter((o) => typeof o.eur === "number" && o.available);
    return ok.length ? Math.min(...ok.map((o) => o.eur)) : null;
  }

  // All eight shops use Central European time.
  const localDate = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date(ms));
  const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00Z") + n * 864e5).toISOString().slice(0, 10);

  // Monday to Sunday, as yyyy-mm-dd
  function weeks(now) {
    const today = localDate(now);
    const monday = addDays(today, -((new Date(today + "T00:00Z").getUTCDay() + 6) % 7));
    return {
      this: { from: monday, to: addDays(monday, 6) },
      next: { from: addDays(monday, 7), to: addDays(monday, 13) },
    };
  }

  // What the whole cart costs per country, in euros. Only the same article counts, and only if it can be ordered.
  // items: [{ qty, rows }], rows as returned for a product, with euro amounts
  function cartTotals(items) {
    const usable = (r) => (r.match === "exact" || r.match === "current") && r.available && typeof r.eur === "number";
    const byCountry = new Map();
    let mix = 0;
    let mixComplete = true;
    for (const { qty, rows } of items) {
      const offers = rows.filter(usable);
      for (const r of offers) {
        const sum = byCountry.get(r.country) || { country: r.country, total: 0, found: 0, home: r.match === "current", approx: false };
        sum.total += r.eur * qty;
        sum.found += 1;
        sum.approx ||= r.currency !== "EUR";
        byCountry.set(r.country, sum);
      }
      if (offers.length) mix += Math.min(...offers.map((r) => r.eur)) * qty;
      else mixComplete = false;
    }
    const totals = [...byCountry.values()].map((s) => ({ ...s, complete: s.found === items.length }));
    totals.sort((a, b) => b.found - a.found || a.total - b.total);
    return { totals, best: totals.find((s) => s.complete) || null, mix: mixComplete && items.length ? mix : null };
  }

  // Some shops give no end date; such an offer counts as running for seven days.
  // Returns every week in which the offer runs, so one can be in both.
  function dealWeeks(start, end, w) {
    if (start < addDays(w.this.from, -21)) return []; // permanent range or leftover data
    const last = end || addDays(start, 6);
    return ["this", "next"].filter((k) => start <= w[k].to && last >= w[k].from);
  }

  function toDeal(country, data, w) {
    const brand = (data.brand && data.brand.name) || data.fullTitle || "";
    if (!/parkside/i.test(brand) || typeof data.storeStartDate !== "number") return null;
    const start = localDate(data.storeStartDate * 1000);
    const end = typeof data.storeEndDate === "number" ? localDate(data.storeEndDate * 1000) : null;
    const inWeeks = dealWeeks(start, end, w);
    if (!inWeeks.length) return null;
    const zone = Object.values(data.zones || {}).find((z) => z.isDefault) || {};
    const discount = (zone.currentPrice || data.price || {}).discount || {};
    const offer = toOffer(country, data, "deal");
    const was = typeof discount.deletedPrice === "number" && offer.price !== null && discount.deletedPrice > offer.price ? discount.deletedPrice : null;
    return {
      ...offer, start, end, weeks: inWeeks, was,
      ian: (data.ians || [])[0] || `${country}-${data.erpNumber}`,
      image: /^https:\/\/www\.lidl\.[a-z]{2}\//.test(data.image || "") ? data.image : null,
    };
  }

  // One group per product (IAN), offers cheapest first; products sold in most countries come first.
  function groupDeals(deals, homes) {
    const byIan = new Map();
    for (const d of deals) {
      const list = byIan.get(d.ian) || byIan.set(d.ian, []).get(d.ian);
      if (!list.some((o) => o.country === d.country)) list.push(d);
    }
    return [...byIan.values()]
      .map((offers) => {
        const home = homes.find((c) => offers.some((o) => o.country === c));
        const named = offers.find((o) => o.country === home) || offers[0];
        const euros = (o) => (typeof o.eur === "number" ? o.eur : Number.MAX_VALUE);
        return { title: named.title, image: named.image, offers: [...offers].sort((a, b) => euros(a) - euros(b)) };
      })
      .sort((a, b) => b.offers.length - a.offers.length || a.title.localeCompare(b.title));
  }

  const DEFAULTS = { onProduct: true, onTiles: true, inCart: true, off: [] };

  // The countries to ask: everything that is not switched off, and always the shop being visited.
  const activeCountries = (off, here) => Object.keys(SHOPS).filter((c) => c === here || !(off || []).includes(c));

  return { DEFAULTS, activeCountries, cartTotals, SHOPS, dealsUrl, weeks, dealWeeks, toDeal, groupDeals, parseProductUrl, gridboxUrl, searchUrl, modelCode, sharesIan, toOffer, pick, parseRates, withEuros, cheapest };
})();
if (typeof module !== "undefined") module.exports = LidlCore;
