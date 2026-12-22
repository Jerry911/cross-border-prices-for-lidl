"use strict";
(async () => {
  const { DEFAULTS, SHOPS } = LidlCore;
  const { el, t, locale, countryName } = LidlUi;
  document.documentElement.lang = locale;
  document.title = t("settings");
  document.querySelector("h1").textContent = t("settings");
  const saved = await browser.storage.local.get(DEFAULTS);

  function checkbox(parent, text, checked, onChange) {
    const label = el("label");
    const input = el("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    label.append(input, text);
    parent.append(label);
  }

  const where = document.getElementById("where");
  where.firstElementChild.textContent = t("settingsWhere");
  for (const key of ["onProduct", "onTiles", "inCart"]) {
    checkbox(where, t(key), saved[key], (on) => browser.storage.local.set({ [key]: on }));
  }

  const countries = document.getElementById("countries");
  countries.firstElementChild.textContent = t("settingsCountries");
  const off = new Set(saved.off);
  for (const code of Object.keys(SHOPS)) {
    checkbox(countries, countryName(code), !off.has(code), (on) => {
      if (on) off.delete(code);
      else off.add(code);
      browser.storage.local.set({ off: [...off] });
    });
  }
  countries.append(el("p", "", t("settingsCountriesNote")));
})();
