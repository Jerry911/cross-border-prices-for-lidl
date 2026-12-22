"use strict";
browser.runtime.getPlatformInfo().then(({ os }) => {
  if (os === "android") document.documentElement.classList.add("android");
});
document.documentElement.lang = LidlUi.locale;
document.title = LidlUi.t("dealsTitle");
LidlDeals.open(document.getElementById("root"), { home: "BE", onSettings: () => browser.runtime.openOptionsPage() });
