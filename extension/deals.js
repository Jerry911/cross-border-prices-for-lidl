"use strict";
// The Parkside card: store offers of this week and next week, grouped by product.
var LidlDeals = (() => {
  const C = LidlCore;
  const { el, t, nameShops, locale, countryName, money, inEuros } = LidlUi;

  const CSS = `
    * { box-sizing: border-box; }
    .deals { font: 14px/1.4 system-ui, sans-serif; color: #17202a; background: #fff; display: flex; flex-direction: column; overflow: hidden; }
    .top { display: flex; align-items: center; justify-content: space-between; background: #17324d; color: #fff; padding-left: 14px; min-height: 44px; }
    h2 { font: inherit; font-weight: 600; margin: 0; }
    button { font: inherit; cursor: pointer; border: 0; background: none; color: inherit; min-height: 44px; min-width: 44px; }
    button:focus-visible, a:focus-visible, select:focus-visible { outline: 3px solid #4a9eda; outline-offset: -3px; }
    .tabs { display: flex; border-bottom: 1px solid #c5ced6; }
    .tabs button { flex: 1; padding: 6px; color: #55626e; border-bottom: 3px solid transparent; }
    .tabs button[aria-pressed=true] { color: #17324d; font-weight: 700; border-bottom-color: #17324d; }
    .tabs small { display: block; font-weight: 400; }
    label { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 14px; border-bottom: 1px solid #e6ebef; }
    select { font: inherit; color: inherit; background: #fff; border: 1px solid #8796a3; border-radius: 6px; padding: 5px 8px; min-height: 36px; }
    .list { overflow-y: auto; min-height: 0; flex: 1; }
    .item { display: flex; gap: 12px; padding: 12px 14px; border-bottom: 1px solid #e6ebef; }
    .item img { width: 64px; height: 64px; object-fit: contain; flex: none; }
    .info { flex: 1; min-width: 0; }
    .name { font-weight: 600; margin-bottom: 4px; overflow-wrap: anywhere; }
    .offer { display: flex; justify-content: space-between; gap: 12px; padding: 5px 6px; margin: 0 -6px; border-radius: 6px; color: inherit; text-decoration: none; }
    .offer:hover { background: #f2f6f9; }
    .offer.best { background: #e3f5ec; }
    .right { text-align: right; white-space: nowrap; }
    .amount { color: #0b5cad; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
    small { display: block; font-size: 12px; color: #55626e; }
    .note { padding: 10px 14px; font-size: 12px; color: #55626e; border-bottom: 1px solid #e6ebef; }
    .note a { color: #0b5cad; display: inline-block; padding: 3px 0; }`;

  const day = (iso) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00Z"));
  const names = (codes) => codes.map(countryName).join(", ");

  function offerRow(o, best) {
    const row = el("a", "offer");
    Object.assign(row, { href: o.url, target: "_blank", rel: "noopener noreferrer", title: o.title });
    if (best !== null && o.eur === best) row.classList.add("best");
    const left = el("span", "", countryName(o.country));
    left.append(el("small", "", o.end ? `${day(o.start)} – ${day(o.end)}` : t("fromDate", day(o.start))));
    const right = el("span", "right");
    const euros = typeof o.eur === "number";
    right.append(el("span", "amount", (o.price === null ? t("view") : euros ? inEuros(o) : money(o.price, o.currency)) + " ↗"));
    const extra = [];
    if (euros && o.currency !== "EUR") extra.push(money(o.price, o.currency));
    if (o.was !== null) extra.push(t("was", money(o.was, o.currency)));
    if (extra.length) right.append(el("small", "", extra.join(", ")));
    if (o.plus !== null) {
      const plus = typeof o.plusEur === "number" ? (o.currency === "EUR" ? "" : "≈\u00a0") + money(o.plusEur, "EUR") : money(o.plus, o.currency);
      right.append(el("small", "", t("withPlus", plus)));
    }
    row.append(left, right);
    return row;
  }

  function itemRow(group) {
    const item = el("div", "item");
    if (group.image) {
      const img = el("img");
      Object.assign(img, { alt: "", loading: "lazy", src: group.image });
      img.addEventListener("error", () => img.remove());
      item.append(img);
    }
    const info = el("div", "info");
    const priced = group.offers.filter((o) => typeof o.eur === "number");
    // Only call something cheapest when there is something to compare it with.
    const best = priced.length > 1 ? priced[0].eur : null;
    info.append(el("div", "name", group.title), ...group.offers.map((o) => offerRow(o, best)));
    item.append(info);
    return item;
  }

  function folderLinks(countries) {
    const box = el("div", "note", t("openFolder") + " ");
    countries.forEach((code, i) => {
      const s = C.SHOPS[code];
      const a = el("a", "", countryName(code));
      Object.assign(a, { href: `https://${s.host}${s.folder}`, target: "_blank", rel: "noopener noreferrer" });
      if (i) box.append(" · ");
      box.append(a);
    });
    return box;
  }

  // Draws the card into `root`. Product names come from a shop in the reader's language, else from `home`.
  async function open(root, { home, onClose, onSettings }) {
    const card = el("section", "deals");
    card.setAttribute("aria-label", t("dealsTitle"));
    const top = el("div", "top");
    top.append(el("h2", "", t("dealsTitle")));
    const tools = el("span");
    top.append(tools);
    if (onSettings) {
      const gear = el("button", "", "⚙");
      gear.setAttribute("aria-label", t("settings"));
      gear.title = t("settings");
      gear.addEventListener("click", onSettings);
      tools.append(gear);
    }
    if (onClose) {
      const close = el("button", "", "✕");
      close.setAttribute("aria-label", t("closeDeals"));
      close.addEventListener("click", onClose);
      tools.append(close);
    }
    const content = el("div", "list");
    content.append(el("div", "note", t("loadingOffers")));
    card.append(top, content);
    root.replaceChildren(el("style", "", CSS), card);

    const answer = await browser.runtime.sendMessage({ type: "deals" }).catch(() => null);
    if (!answer || !answer.shops) {
      content.replaceChildren(el("div", "note", t("offersFailed")));
      return;
    }

    const { shops, weeks } = answer;
    const all = shops.flatMap((s) => s.deals || []);
    let week = "this";
    let country = "";

    const tabs = el("div", "tabs");
    const buttons = ["this", "next"].map((w) => {
      const b = el("button", "", w === "this" ? t("thisWeek") : t("nextWeek"));
      b.append(el("small", "", `${day(weeks[w].from)} – ${day(weeks[w].to)}`));
      b.addEventListener("click", () => { week = w; draw(); });
      return b;
    });
    tabs.append(...buttons);

    const label = el("label", "", t("country"));
    const select = el("select");
    select.append(new Option(t("allCountries"), ""), ...shops.map((s) => s.country).map((c) => new Option(countryName(c), c)));
    select.addEventListener("change", () => { country = select.value; draw(); });
    label.append(select);
    content.before(tabs, label);

    function draw() {
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (week === "this"))));
      const deals = all.filter((d) => d.weeks.includes(week));
      const groups = C.groupDeals(deals, [...nameShops, home]).filter((g) => !country || g.offers.some((o) => o.country === country));
      const failed = shops.filter((s) => s.error).map((s) => s.country);
      const empty = shops.filter((s) => !s.error && !deals.some((d) => d.country === s.country)).map((s) => s.country);
      const rows = groups.map(itemRow);
      if (!rows.length) rows.push(el("div", "note", week === "next" ? t("nothingNext") : t("nothingThis")));
      if (failed.length) rows.push(el("div", "note", t("failedShops", names(failed))));
      if (empty.length && !country) rows.push(el("div", "note", t(week === "this" ? "emptyThis" : "emptyNext", names(empty))));
      rows.push(folderLinks(shops.map((s) => s.country)));
      content.replaceChildren(...rows);
      content.scrollTop = 0;
    }
    draw();
  }

  return { open };
})();
