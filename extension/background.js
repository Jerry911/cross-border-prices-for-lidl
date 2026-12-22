"use strict";
const C = LidlCore;
const CACHE_MS = 15 * 60 * 1000;

async function getJson(url, timeout = 12000) {
  const res = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function gridbox(country, lang, erp) {
  const list = await getJson(C.gridboxUrl(country, lang, erp));
  return Array.isArray(list) ? list[0] || null : null;
}

async function search(country, lang, q, size) {
  const json = await getJson(C.searchUrl(country, lang, q, size));
  return (json.items || []).map((i) => i.gridbox && i.gridbox.data).filter(Boolean);
}

// Daily European Central Bank rates, kept for 12 hours. An older copy beats none.
async function getRates() {
  const { rates } = await browser.storage.local.get("rates");
  if (rates && Date.now() - rates.at < 12 * 60 * 60 * 1000) return rates.values;
  try {
    const res = await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", {
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const values = C.parseRates(await res.text());
    if (Object.keys(values).length < 2) throw new Error("No rates in the file");
    await browser.storage.local.set({ rates: { at: Date.now(), values } });
    return values;
  } catch {
    return rates ? rates.values : { EUR: 1 };
  }
}

function shopLang(country) {
  const langs = C.SHOPS[country].langs;
  const ui = browser.i18n.getUILanguage().slice(0, 2);
  return langs.includes(ui) ? ui : langs[0];
}

async function findIn(country, source) {
  const lang = shopLang(country);

  // Shops often share product numbers; this also finds the same colour or size.
  const same = await gridbox(country, lang, source.erpNumber).catch(() => null);
  if (same && C.sharesIan(source, same)) return C.toOffer(country, same, "exact");

  for (const ian of (source.ians || []).slice(0, 3)) {
    const hit = C.pick(source, await search(country, lang, ian, 10), "exact");
    if (hit) return C.toOffer(country, hit, "exact");
  }

  const code = C.modelCode(source.fullTitle);
  if (code) {
    const hit = C.pick(source, await search(country, lang, code.query, 10), "model");
    if (hit) return C.toOffer(country, hit, "model");
  }
  return { country, notFound: true };
}

async function compare({ country, erp, lang }) {
  const key = `${country}:${lang}:${erp}`;
  const cached = (await browser.storage.session.get(key))[key];
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.rows;

  const source = await gridbox(country, lang, erp);
  if (!source) return null;

  const rows = await Promise.all(
    Object.keys(C.SHOPS).map((c) =>
      c === country
        ? C.toOffer(c, source, "current")
        : findIn(c, source).catch(() => ({ country: c, error: true }))
    )
  );
  if (!rows.some((r) => r.error)) await browser.storage.session.set({ [key]: { at: Date.now(), rows } });
  return rows;
}

async function deals() {
  const weeks = C.weeks(Date.now());
  const key = `deals:${weeks.this.from}`;
  const cached = (await browser.storage.session.get(key))[key];
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return { weeks, shops: cached.shops };
  const shops = await Promise.all(
    Object.keys(C.SHOPS).map(async (country) => {
      try {
        const json = await getJson(C.dealsUrl(country, shopLang(country)), 25000);
        const found = (json.items || [])
          .map((i) => i.gridbox && i.gridbox.data)
          .filter(Boolean)
          .map((d) => C.toDeal(country, d, weeks))
          .filter(Boolean);
        return { country, deals: found };
      } catch {
        return { country, error: true };
      }
    })
  );
  if (!shops.some((s) => s.error)) await browser.storage.session.set({ [key]: { at: Date.now(), shops } });
  return { weeks, shops };
}

async function answer(msg) {
  if (msg.type === "deals") {
    const [{ weeks, shops }, rates] = await Promise.all([deals(), getRates()]);
    return {
      weeks,
      shops: shops.map((s) => (s.deals ? { ...s, deals: s.deals.map((d) => C.withEuros(d, rates)) } : s)),
    };
  }
  if (msg.type === "compare") {
    const [rows, rates] = await Promise.all([compare(msg.product), getRates()]);
    return { rows: rows && rows.map((r) => C.withEuros(r, rates)) };
  }
  return { failed: true };
}

// Returning true keeps the channel open for the later reply, in Firefox and in Chrome.
browser.runtime.onMessage.addListener((msg, _sender, reply) => {
  answer(msg || {}).then(reply, () => reply({ failed: true }));
  return true;
});
