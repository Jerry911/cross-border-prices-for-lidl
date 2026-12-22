"use strict";
(() => {
  const C = LidlCore;
  const CSS = `
    :host { all: initial; position: fixed; left: 12px; bottom: 12px; z-index: 2147483000; }
    * { box-sizing: border-box; }
    .card { font: 14px/1.4 system-ui, sans-serif; color: #17202a; background: #fff; border: 1px solid #c5ced6;
      border-radius: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.2); width: 310px; max-width: calc(100vw - 24px); overflow: hidden; }
    .card.closed { width: auto; }
    button { font: inherit; font-weight: 600; color: #fff; background: #17324d; border: 0; width: 100%; min-height: 44px;
      padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; text-align: left; }
    button:focus-visible, a:focus-visible { outline: 3px solid #4a9eda; outline-offset: -3px; }
    button.more { color: #0b5cad; background: #fff; border-top: 1px solid #e6ebef; }
    button.more:hover { background: #f2f6f9; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 9px 14px; border-top: 1px solid #e6ebef; color: inherit; text-decoration: none; }
    a.row:hover { background: #f2f6f9; }
    .row.best { background: #e3f5ec; }
    .price { font-weight: 700; white-space: nowrap; text-align: right; }
    a.row .amount { color: #0b5cad; text-decoration: underline; text-underline-offset: 3px; }
    a.row:hover .amount { text-decoration-thickness: 2px; }
    small { display: block; font-size: 12px; font-weight: 400; color: #55626e; }
    .body { max-height: calc(100vh - 90px); overflow-y: auto; }
    .none { color: #55626e; font-weight: 400; }
    .note { padding: 8px 14px; border-top: 1px solid #e6ebef; font-size: 12px; color: #55626e; }
    [hidden] { display: none; }`;

  const { el, t, countryName, money, inEuros } = LidlUi;

  // Second card: Parkside store offers
  const DEALS_CSS = `
    :host { all: initial; position: fixed; left: 12px; bottom: 12px; z-index: 2147483001; }
    .deals { width: 400px; max-width: calc(100vw - 24px); height: 620px; max-height: calc(100vh - 24px);
      border: 1px solid #c5ced6; border-radius: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.25); }
    @media (min-width: 760px) { :host { left: 334px; } }`;
  let dealsHost = null;

  function openDeals() {
    if (dealsHost) return;
    dealsHost = document.createElement("div");
    dealsHost.id = "cross-border-parkside";
    const shadow = dealsHost.attachShadow({ mode: "open" });
    const root = el("div");
    shadow.append(el("style", "", DEALS_CSS), root);
    document.documentElement.append(dealsHost);
    const here = Object.keys(C.SHOPS).find((c) => C.SHOPS[c].host === location.hostname);
    LidlDeals.open(root, { home: here, onClose: () => { dealsHost.remove(); dealsHost = null; } });
  }

  let host = null;
  let open = window.innerWidth >= 700;
  let currentKey = "";

  function show(headline, body) {
    if (!host || !host.isConnected) {
      host = document.createElement("div");
      host.id = "cross-border-prices";
      host.attachShadow({ mode: "open" });
      document.documentElement.append(host);
    }
    const card = el("div", "card");
    const btn = el("button");
    const arrow = el("span");
    const box = el("div", "body");
    const more = el("button", "more", t("dealsLink"));
    more.append(el("span", "", "→"));
    more.addEventListener("click", openDeals);
    box.append(...body, more);
    const sync = () => {
      card.classList.toggle("closed", !open);
      box.hidden = !open;
      arrow.textContent = open ? "▾" : "▴";
      btn.setAttribute("aria-expanded", String(open));
    };
    btn.append(el("span", "", headline), arrow);
    btn.addEventListener("click", () => {
      open = !open;
      browser.storage.local.set({ open });
      sync();
    });
    sync();
    card.append(btn, box);
    host.shadowRoot.replaceChildren(el("style", "", CSS), card);
  }

  function rowFor(r, best) {
    const name = countryName(r.country);
    if (r.error) {
      const row = el("div", "row");
      row.append(el("span", "", name), el("span", "price none", t("couldNotLoad")));
      return row;
    }
    const row = el(r.match === "current" ? "div" : "a", "row");
    if (r.match !== "current") Object.assign(row, { href: r.url, target: "_blank", rel: "noopener noreferrer", title: r.title });
    const left = el("span", "", name);
    if (r.match === "current") left.append(el("small", "", t("thisPage")));
    if (r.match === "model") left.append(el("small", "", t("sameModel")));
    if (!r.available) left.append(el("small", "", t("notOnline")));
    const right = el("span", "price");
    const euros = typeof r.eur === "number";
    const foreign = r.currency !== "EUR";
    const shown = r.price === null ? "" : euros ? inEuros(r) : money(r.price, r.currency);
    const amount = r.price === null ? t("viewProduct") : r.from ? t("fromPrice", shown) : shown;
    right.append(el("span", "amount", r.match === "current" ? amount : `${amount} ↗`));
    if (r.match !== "current") row.setAttribute("aria-label", t("opensTab", name, amount));
    if (r.price !== null && foreign) right.append(el("small", "", euros ? money(r.price, r.currency) : t("noRate")));
    if (r.plus !== null) {
      const plus = typeof r.plusEur === "number" ? (foreign ? "≈\u00a0" : "") + money(r.plusEur, "EUR") : money(r.plus, r.currency);
      right.append(el("small", "", t("withPlus", plus)));
    }
    if (r.available && euros && r.eur === best) row.classList.add("best");
    row.append(left, right);
    return row;
  }

  function render(rows) {
    const best = C.cheapest(rows);
    const sorted = rows.filter((r) => !r.notFound).sort((a, b) => (a.eur ?? Infinity) - (b.eur ?? Infinity) || 0);
    const missing = rows.filter((r) => r.notFound).map((r) => countryName(r.country));
    const converted = sorted.some((r) => typeof r.eur === "number" && r.currency !== "EUR");
    const others = rows.filter((r) => r.match === "exact" || r.match === "model");
    const winner = sorted.find((r) => r.available && r.eur === best);
    let headline = t("pricesAbroad");
    if (!others.length) headline = rows.some((r) => r.error) ? t("someShopsFailed") : t("notElsewhere");
    else if (winner) headline = t("lowest", countryName(winner.country), inEuros(winner));
    const notes = [];
    if (missing.length) notes.push(el("div", "note", t("notFoundIn", missing.join(", "))));
    notes.push(el("div", "note", t("sortNote") +
      (converted ? " " + t("ecbNote") : "")));
    show(headline, [...sorted.map((r) => rowFor(r, best)), ...notes]);
  }

  async function check() {
    const product = C.parseProductUrl(location.href);
    const key = product ? `${product.country}:${product.lang}:${product.erp}` : "";
    if (key === currentKey) return;
    currentKey = key;
    if (!product) {
      if (host) host.remove();
      return;
    }
    show(t("checking"), []);
    const answer = await browser.runtime.sendMessage({ type: "compare", product }).catch(() => null);
    if (key !== currentKey) return; // the visitor moved on to another product
    if (answer && answer.rows) render(answer.rows);
    else show(t("compareFailed"), [el("div", "note", t("reload"))]);
  }

  browser.storage.local.get("open").then((s) => {
    if (typeof s.open === "boolean") open = s.open;
    check();
    setInterval(check, 1000); // the shop changes products and colours without reloading
  });
})();
