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
    button.plain { color: #55626e; font-weight: 400; }
    .head { padding: 10px 14px 4px; font-weight: 600; border-top: 1px solid #e6ebef; }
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

  const { diff, el, t, countryName, money, inEuros } = LidlUi;
  const here = Object.keys(C.SHOPS).find((c) => C.SHOPS[c].host === location.hostname);
  const openSettings = () => browser.runtime.sendMessage({ type: "settings" }).catch(() => {});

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
    LidlDeals.open(root, { home: here, onSettings: openSettings, onClose: () => { dealsHost.remove(); dealsHost = null; } });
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
    const gear = el("button", "more plain", t("settings"));
    gear.append(el("span", "", "⚙"));
    gear.addEventListener("click", openSettings);
    box.append(...body, more, gear);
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

  function rowFor(r, best, home) {
    const name = countryName(r.country);
    if (r.error) {
      const row = el("div", "row");
      row.append(el("span", "", name), el("span", "price none", t(r.paused ? "paused" : "couldNotLoad")));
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
    const extra = [];
    if (r.price !== null && foreign) extra.push(euros ? money(r.price, r.currency) : t("noRate"));
    if (diff(r, home)) extra.push(diff(r, home));
    if (extra.length) right.append(el("small", "", extra.join(" · ")));
    if (r.plus !== null) {
      const plus = typeof r.plusEur === "number" ? (foreign ? "≈\u00a0" : "") + money(r.plusEur, "EUR") : money(r.plus, r.currency);
      right.append(el("small", "", t("withPlus", plus)));
    }
    if (r.available && euros && r.eur === best) row.classList.add("best");
    row.append(left, right);
    return row;
  }

  // The price list of one product, used in the card and in the labels
  function priceRows(rows) {
    const best = C.cheapest(rows);
    const home = rows.find((r) => r.match === "current");
    const sorted = rows.filter((r) => !r.notFound).sort((a, b) => (a.eur ?? Infinity) - (b.eur ?? Infinity) || 0);
    const missing = rows.filter((r) => r.notFound).map((r) => countryName(r.country));
    const nodes = sorted.map((r) => rowFor(r, best, home));
    if (missing.length) nodes.push(el("div", "note", t("notFoundIn", missing.join(", "))));
    return { best, sorted, nodes };
  }

  function render(rows) {
    const { best, sorted, nodes } = priceRows(rows);
    const converted = sorted.some((r) => typeof r.eur === "number" && r.currency !== "EUR");
    const others = rows.filter((r) => r.match === "exact" || r.match === "model");
    const winner = sorted.find((r) => r.available && r.eur === best);
    let headline = t("pricesAbroad");
    if (!others.length) headline = rows.some((r) => r.error) ? t("someShopsFailed") : t("notElsewhere");
    else if (winner) headline = t("lowest", countryName(winner.country), inEuros(winner));
    show(headline, [...nodes, el("div", "note", t("sortNote") + (converted ? " " + t("ecbNote") : ""))]);
  }

  // ---- Labels on product tiles and on the items in the cart ----

  const LABEL_CSS = CSS.slice(CSS.indexOf("* {")) + `
    :host { all: initial; display: block; position: relative; z-index: 3; margin: 6px 0; }
    .label { font: 13px/1.35 system-ui, sans-serif; color: #17202a; background: #fff; border: 1px solid #c5ced6; border-radius: 8px; overflow: hidden; max-width: 340px; }
    .label > button { min-height: 32px; padding: 5px 9px; background: #f2f6f9; color: #17202a; font-weight: 400; gap: 6px; }
    .label.cheaper > button { background: #e3f5ec; font-weight: 600; }
    .row { padding: 6px 9px; gap: 8px; }
    .price { white-space: normal; }
    .amount { white-space: nowrap; }
    .note { padding: 6px 9px; }`;
  const labels = new Map(); // the page element that holds the label -> { key, host }

  function labelText(rows) {
    const home = rows.find((r) => r.match === "current");
    const others = rows.filter((r) => r.match === "exact" && r.available && typeof r.eur === "number").sort((a, b) => a.eur - b.eur);
    if (!others.length) return { text: t("compareAbroad"), cheaper: false };
    const top = others[0];
    if (home && home.available && typeof home.eur === "number" && top.eur > home.eur - 0.005) return { text: t("cheapestHere"), cheaper: false };
    const gap = diff(top, home);
    return { text: `${countryName(top.country)} ${inEuros(top)}${gap ? ` (${gap})` : ""}`, cheaper: !!gap };
  }

  // `full` says whether `rows` already come from the full search.
  function putLabel(holder, product, rows, full) {
    const old = labels.get(holder);
    if (old) old.host.remove();
    const box = document.createElement("div");
    box.dataset.crossBorder = product.erp;
    const shadow = box.attachShadow({ mode: "open" });
    const label = el("div", "label");
    const btn = el("button");
    const list = el("div");
    list.hidden = true;
    btn.type = "button";
    const fill = (r) => {
      const { text, cheaper } = labelText(r);
      label.classList.toggle("cheaper", cheaper);
      btn.replaceChildren(el("span", "", text), el("span", "", list.hidden ? "▾" : "▴"));
      list.replaceChildren(...priceRows(r).nodes);
    };
    fill(rows);
    btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", async () => {
      list.hidden = !list.hidden;
      btn.setAttribute("aria-expanded", String(!list.hidden));
      btn.lastChild.textContent = list.hidden ? "▾" : "▴";
      if (full || list.hidden) return;
      full = true;
      list.append(el("div", "note", t("checking")));
      const answer = await browser.runtime.sendMessage({ type: "compare", product }).catch(() => null);
      if (answer && answer.rows) fill(answer.rows);
      else {
        full = false;
        list.lastChild.textContent = t("compareFailed");
      }
    });
    // Tiles are links as a whole: keep a click on the label from opening the product here.
    for (const type of ["click", "mousedown", "pointerdown", "touchstart"]) box.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    label.append(btn, list);
    shadow.append(el("style", "", LABEL_CSS), label);
    holder.append(box);
    labels.set(holder, { key: product.erp, host: box });
  }

  const hasLabel = (holder, erp) => {
    const l = labels.get(holder);
    return !!l && l.key === erp && l.host.isConnected && l.host.dataset.crossBorder === erp;
  };

  function clearLabels() {
    for (const { host: h } of labels.values()) h.remove();
    labels.clear();
    tileRows.clear();
    asked.clear();
  }

  function productIn(node) {
    const a = node.querySelector('a[href*="/p/"]');
    if (!a) return null;
    const p = C.parseProductUrl(a.href);
    return p && p.country === here ? p : null;
  }

  // ---- Product tiles ----

  const tileRows = new Map(); // product number -> rows
  const asked = new Set();

  async function scanTiles() {
    const wanted = [];
    let lang = null;
    for (const tile of document.querySelectorAll(".odsc-tile")) {
      const box = tile.getBoundingClientRect();
      if (!box.width || box.bottom < -300 || box.top > window.innerHeight + 600) continue; // only near the screen
      const product = productIn(tile);
      if (!product) continue;
      const holder = tile.querySelector(".odsc-tile__inner") || tile;
      if (hasLabel(holder, product.erp)) continue;
      if (tileRows.has(product.erp)) putLabel(holder, product, tileRows.get(product.erp), false);
      else if (!asked.has(product.erp) && wanted.length < 40) {
        asked.add(product.erp);
        wanted.push(product.erp);
        lang = product.lang;
      }
    }
    if (!wanted.length) return;
    const answer = await browser.runtime.sendMessage({ type: "quick", country: here, lang, erps: wanted }).catch(() => null);
    for (const [erp, rows] of Object.entries((answer && answer.items) || {})) if (rows.length) tileRows.set(erp, rows);
  }

  // ---- Shopping cart ----

  // The number between the minus and plus buttons
  function quantity(item) {
    const field = item.querySelector("input[type=number], select");
    if (field && /^\d{1,3}$/.test(field.value)) return Number(field.value);
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.data.trim();
      if (!/^\d{1,3}$/.test(text)) continue;
      let up = walker.currentNode.parentElement;
      for (let i = 0; i < 3 && up && up !== item; i++, up = up.parentElement) if (up.querySelector("button")) return Number(text);
    }
    return null;
  }

  function cartItems() {
    let nodes = [...document.querySelectorAll(".cart-item")];
    if (!nodes.length) {
      nodes = [...document.querySelectorAll("main li")].filter((li) => productIn(li) && ![...li.querySelectorAll("li")].some(productIn) && quantity(li));
    }
    return nodes.map((node) => ({ node, product: productIn(node), qty: quantity(node) || 1 })).filter((i) => i.product);
  }

  function renderCart(items, results) {
    const known = items.map((i, n) => ({ ...i, rows: results[n] })).filter((i) => i.rows);
    const { totals, best, mix } = C.cartTotals(known);
    const complete = known.length === items.length;
    const euros = (v, approx) => (approx ? "≈\u00a0" : "") + money(v, "EUR");
    const body = totals.map((s) => {
      const row = el("div", "row");
      const left = el("span", "", countryName(s.country));
      if (s.home) left.append(el("small", "", t("thisCart")));
      if (!s.complete) left.append(el("small", "", t("itemsOf", s.found, known.length)));
      const right = el("span", "price", euros(s.total, s.approx));
      const home = totals.find((x) => x.home);
      if (s.complete && home && home.complete && !s.home) {
        const d = diff({ eur: s.total }, { eur: home.total });
        if (d) right.append(el("small", "", d));
      }
      if (complete && s === best) row.classList.add("best");
      row.append(left, right);
      return row;
    });
    const mixed = mix !== null && known.length > 1 && (!best || mix < best.total - 0.005);
    if (mixed) body.push(el("div", "note", t("cartMix", euros(mix, true))));
    body.push(el("div", "head", t("cartPerItem")));
    for (const i of known) {
      const { best: low, sorted } = priceRows(i.rows);
      const offer = sorted.find((r) => r.available && r.eur === low);
      const row = el(offer && offer.match !== "current" ? "a" : "div", "row");
      if (row.tagName === "A") Object.assign(row, { href: offer.url, target: "_blank", rel: "noopener noreferrer" });
      row.append(el("span", "", (i.qty > 1 ? `${i.qty} × ` : "") + (i.rows.find((r) => r.match === "current") || {}).title));
      const right = el("span", "price");
      if (offer) right.append(el("span", "amount", inEuros(offer) + (row.tagName === "A" ? " ↗" : "")), el("small", "", countryName(offer.country)));
      row.append(right);
      body.push(row);
    }
    if (!complete) body.push(el("div", "note", t("couldNotLoad")));
    const bad = [...new Set(known.flatMap((i) => i.rows.filter((r) => r.error).map((r) => countryName(r.country))))];
    if (bad.length) body.push(el("div", "note", t("failedShops", bad.join(", "))));
    body.push(el("div", "note", t("cartNote")));
    const headline = !complete || !(best || mix !== null) ? t("cartTitle")
      : !best || (best.home && mixed) ? t("cartMix", euros(mix, true))
      : best.home ? t("cartCheapestHere") : t("cartLowest", countryName(best.country), euros(best.total, best.approx));
    show(headline, body);
  }

  let cartRun = null; // { key, items, results }

  async function checkCart() {
    const items = cartItems();
    const key = items.length ? "cart:" + items.map((i) => `${i.product.erp}x${i.qty}`).join(",") : "";
    if (cartRun && cartRun.key === key && key) {
      items.forEach((i, n) => {
        const rows = cartRun.results && cartRun.results[n];
        if (rows && !hasLabel(i.node, i.product.erp)) putLabel(i.node, i.product, rows, true);
      });
      return;
    }
    if (!key) {
      cartRun = null;
      if (currentKey.startsWith("cart") && host) host.remove();
      currentKey = "";
      return;
    }
    const run = (cartRun = { key, results: null });
    if (!currentKey.startsWith("cart")) show(t("checking"), []);
    currentKey = key;
    const answer = await browser.runtime.sendMessage({ type: "cart", products: items.map((i) => i.product) }).catch(() => null);
    if (cartRun !== run) return; // the cart changed meanwhile
    if (!answer || !answer.items) return show(t("compareFailed"), [el("div", "note", t("reload"))]);
    run.results = answer.items;
    renderCart(items, run.results);
  }

  // ---- Product page ----

  async function check() {
    const product = settings.onProduct ? C.parseProductUrl(location.href) : null;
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

  // ---- Settings and the regular look at the page ----

  let settings = null;

  function scan() {
    for (const [holder, l] of labels) if (!holder.isConnected) { l.host.remove(); labels.delete(holder); }
    if (/^\/otc\/cart/.test(location.pathname)) {
      if (settings.inCart) checkCart();
      else if (currentKey) { currentKey = ""; cartRun = null; if (host) host.remove(); }
      return;
    }
    cartRun = null;
    check();
    if (settings.onTiles) scanTiles();
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.keys(C.DEFAULTS).some((k) => k in changes)) return;
    for (const k of Object.keys(C.DEFAULTS)) if (k in changes) settings[k] = changes[k].newValue ?? C.DEFAULTS[k];
    clearLabels();
    cartRun = null;
    currentKey = "";
    if (host) host.remove();
    scan();
  });

  browser.storage.local.get({ ...C.DEFAULTS, open: null }).then(({ open: wasOpen, ...saved }) => {
    settings = saved;
    if (typeof wasOpen === "boolean") open = wasOpen;
    scan();
    setInterval(scan, 1000); // the shop changes products, tiles and colours without reloading
  });
})();
