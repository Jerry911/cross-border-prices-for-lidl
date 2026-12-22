"use strict";
// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ext = path.join(__dirname, fs.existsSync(path.join(__dirname, "../extension")) ? "../extension" : "../ext");
const C = require(path.join(ext, "core.js"));

const row = (country, eur, o = {}) => ({ country, eur, match: "exact", available: true, currency: "EUR", ...o });
const item = (erp, ian, title, o = {}) => ({ erpNumber: erp, productId: Number(erp), ians: [ian], fullTitle: title, price: { price: 1 }, ...o });

test("product addresses", () => {
  assert.deepEqual(C.parseProductUrl("https://www.lidl.be/p/nl-BE/x/p100407117?a=1"), { country: "BE", erp: "100407117", lang: "nl" });
  assert.deepEqual(C.parseProductUrl("https://www.lidl.pl/p/x/p100398386002"), { country: "PL", erp: "100398386002", lang: "pl" });
  assert.equal(C.parseProductUrl("https://www.lidl.be/c/nl-BE/x/s1"), null);
  assert.equal(C.parseProductUrl("https://example.org/p/x/p1"), null);
});

test("the same article is found under another product number", () => {
  const be = item("100407117", "514843", "PARKSIDE® Alleszuiger »PWD 30 C1«");
  const de = item("100407151", "514843", "PARKSIDE® Nass-/ Trockensauger »PWD 30 C1«");
  const other = item("300000773", "300000773", "Geschenkkarte");
  assert.equal(C.pick(be, [other, de], "exact"), de);
  assert.equal(C.pick(be, [other], "exact"), null);
});

test("model codes", () => {
  assert.equal(C.modelCode("»PAFR 20-Li B2« sin batería").key, "PAFR20LIB2");
  assert.equal(C.modelCode("CRIVIT Wandelrugzak 30 L"), null);
  const a = item("1", "10", "X PWD 30 C1"), b = item("2", "20", "Y PWD 30 C1"), c = item("3", "30", "Y PWD 30 C10");
  assert.equal(C.pick(a, [c, b], "model"), b);
});

test("cheapest ignores what cannot be ordered or converted", () => {
  assert.equal(C.cheapest([row("BE", 10), row("DE", 5, { available: false }), row("CZ", null)]), 10);
});

test("cart totals", () => {
  const cart = [
    { qty: 2, rows: [row("BE", 10, { match: "current" }), row("DE", 8), row("CZ", 7, { currency: "CZK" })] },
    { qty: 1, rows: [row("BE", 20, { match: "current" }), row("DE", 25), row("FR", 1, { match: "model" }), row("NL", 2, { available: false })] },
  ];
  const { totals, best, mix } = C.cartTotals(cart);
  assert.deepEqual(totals.map((t) => [t.country, t.total, t.complete]), [["BE", 40, true], ["DE", 41, true], ["CZ", 14, false]]);
  assert.equal(best.country, "BE");
  assert.equal(mix, 34);
  assert.equal(totals[2].approx, true);
  assert.equal(C.cartTotals([{ qty: 1, rows: [] }]).mix, null);
});

test("countries that are switched off", () => {
  assert.deepEqual(C.activeCountries(["CZ", "BE", "PL"], "BE"), ["BE", "FR", "ES", "DE", "NL", "SK"]);
  assert.equal(C.activeCountries([], undefined).length, 8);
});

test("exchange rates", () => {
  const rates = C.parseRates("<Cube currency='CZK' rate='24.500'/><Cube currency='PLN' rate='4.4383'/>");
  assert.deepEqual(rates, { EUR: 1, CZK: 24.5, PLN: 4.4383 });
  assert.equal(C.withEuros({ price: 49, plus: null, currency: "CZK" }, rates).eur, 2);
  assert.equal(C.withEuros({ price: 49, plus: null, currency: "HUF" }, rates).eur, null);
});

test("deal weeks", () => {
  const w = C.weeks(Date.parse("2026-12-21T20:48Z"));
  assert.deepEqual(w, { this: { from: "2026-12-21", to: "2026-12-27" }, next: { from: "2026-12-28", to: "2027-01-03" } });
  assert.deepEqual(C.dealWeeks("2026-12-26", "2027-01-08", w), ["this", "next"]);
  assert.deepEqual(C.dealWeeks("2026-12-17", null, w), ["this"]);
  assert.deepEqual(C.dealWeeks("2022-03-04", null, w), []);
});

test("Lidl Plus price that replaces the main price", () => {
  const o = C.toOffer("FR", { price: { price: 15.99 }, regionsPrices: { 1: { currentPrice: { price: 15.99 }, lidlPlusPrice: { price: 15.99, discount: { deletedPrice: 19.99 } } } } }, "exact");
  assert.equal(o.price, 19.99);
  assert.equal(o.plus, 15.99);
});

test("every language has the same texts, and the manifest covers every shop", () => {
  const read = (l) => JSON.parse(fs.readFileSync(path.join(ext, "_locales", l, "messages.json")));
  const keys = Object.keys(read("en")).sort();
  for (const l of fs.readdirSync(path.join(ext, "_locales"))) assert.deepEqual(Object.keys(read(l)).sort(), keys, l);
  const m = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json")));
  for (const { host } of Object.values(C.SHOPS)) {
    assert.ok(m.permissions.includes(`https://${host}/*`));
    assert.ok(m.content_scripts[0].matches.includes(`https://${host}/*`));
  }
});
