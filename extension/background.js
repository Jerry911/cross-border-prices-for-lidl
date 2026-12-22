"use strict";
const C = LidlCore;
const CACHE_MS = 15 * 60 * 1000;

const PAUSE_MS = 60 * 60 * 1000;

class Refused extends Error {}

// Every request to a shop goes through here. A shop that refuses is left alone for an hour.
async function getJson(country, url, timeout = 12000) {
  const key = `paused:${country}`;
  if (Date.now() < ((await browser.storage.local.get(key))[key] || 0)) throw new Refused(country);
  const res = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(timeout) });
  let refused = [401, 403, 429].includes(res.status);
  if (!refused) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trimStart().startsWith("<")) return JSON.parse(text);
    refused = true; // a web page instead of data: a block or a human check
  }
  await browser.storage.local.set({ [key]: Date.now() + PAUSE_MS });
  throw new Refused(country);
}

const failure = (country, e) => ({ country, error: true, paused: e instanceof Refused });

async function countriesFor(here) {
  const { off } = await browser.storage.local.get({ off: [] });
  return C.activeCountries(off, here);
}

async function gridboxes(country, lang, erps) {
  const list = await getJson(country, C.gridboxUrl(country, lang, erps));
  return Array.isArray(list) ? list : [];
}

async function gridbox(country, lang, erp) {
  return (await gridboxes(country, lang, [erp]))[0] || null;
}

async function search(country, lang, q, size) {
  const json = await getJson(country, C.searchUrl(country, lang, q, size));
  return (json.items || []).map((i) => i.gridbox && i.gridbox.data).filter(Boolean);
}

// Daily European Central Bank rates, kept for 12 hours. If the bank cannot be reached, a copy of up to a week old is used.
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
    return rates && Date.now() - rates.at < 7 * 24 * 60 * 60 * 1000 ? rates.values : { EUR: 1 };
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
  const same = await gridbox(country, lang, source.erpNumber).catch((e) => {
    if (e instanceof Refused) throw e;
    return null;
  });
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
  const countries = await countriesFor(country);
  const key = `${country}:${lang}:${erp}:${countries}`;
  const cached = (await browser.storage.session.get(key))[key];
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.rows;

  const source = await gridbox(country, lang, erp);
  if (!source) return null;

  const rows = await Promise.all(
    countries.map((c) =>
      c === country
        ? C.toOffer(c, source, "current")
        : findIn(c, source).catch((e) => failure(c, e))
    )
  );
  if (!rows.some((r) => r.error)) await browser.storage.session.set({ [key]: { at: Date.now(), rows } });
  return rows;
}

// A few products at a time, so a full cart does not send everything at once.
async function compareMany(products) {
  const out = new Array(products.length);
  let next = 0;
  const worker = async () => {
    while (next < products.length) {
      const i = next++;
      out[i] = await compare(products[i]).catch(() => null);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}

// Quick lookup for product tiles: one request per shop for all tiles together, by product number only.
// The full search runs when the visitor opens a label.
async function quick({ country, lang, erps }) {
  const countries = await countriesFor(country);
  const key = (erp) => `quick:${country}:${erp}:${countries}`;
  const cached = await browser.storage.session.get(erps.map(key));
  const result = {};
  const wanted = [];
  for (const erp of erps) {
    const hit = cached[key(erp)];
    if (hit && Date.now() - hit.at < CACHE_MS) result[erp] = hit.rows;
    else wanted.push(erp);
  }
  if (!wanted.length) return result;
  const lists = await Promise.all(
    countries.map((c) =>
      gridboxes(c, c === country ? lang : shopLang(c), wanted).then((list) => ({ c, list }), () => ({ c, list: null }))
    )
  );
  const own = lists.find((l) => l.c === country).list || [];
  const save = {};
  for (const erp of wanted) {
    const source = own.find((d) => String(d.erpNumber) === erp);
    if (!source) continue;
    const rows = [];
    for (const { c, list } of lists) {
      const hit = c === country ? source : (list || []).find((d) => String(d.erpNumber) === erp && C.sharesIan(source, d));
      if (hit) rows.push(C.toOffer(c, hit, c === country ? "current" : "exact"));
    }
    result[erp] = rows;
    if (lists.every((l) => l.list)) save[key(erp)] = { at: Date.now(), rows };
  }
  await browser.storage.session.set(save);
  return result;
}

async function deals() {
  const weeks = C.weeks(Date.now());
  const countries = await countriesFor();
  const key = `deals:${weeks.this.from}:${countries}`;
  const cached = (await browser.storage.session.get(key))[key];
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return { weeks, shops: cached.shops };
  const shops = await Promise.all(
    countries.map(async (country) => {
      try {
        const json = await getJson(country, C.dealsUrl(country, shopLang(country)), 25000);
        const found = (json.items || [])
          .map((i) => i.gridbox && i.gridbox.data)
          .filter(Boolean)
          .map((d) => C.toDeal(country, d, weeks))
          .filter(Boolean);
        return { country, deals: found };
      } catch (e) {
        return failure(country, e);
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
  if (msg.type === "settings") {
    await browser.runtime.openOptionsPage();
    return {};
  }
  if (msg.type === "cart") {
    const [items, rates] = await Promise.all([compareMany(msg.products), getRates()]);
    return { items: items.map((rows) => rows && rows.map((r) => C.withEuros(r, rates))) };
  }
  if (msg.type === "quick") {
    const [found, rates] = await Promise.all([quick(msg), getRates()]);
    return { items: Object.fromEntries(Object.entries(found).map(([erp, rows]) => [erp, rows.map((r) => C.withEuros(r, rates))])) };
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
