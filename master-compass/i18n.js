/* Picks the interface language before app.js runs.
 * Order: ?lang=tr in the address (also remembered), the last choice in this browser,
 * then the browser language. English is the source text; dictionaries live in i18n/<lang>.js.
 */
(function () {
  const KEY = "master-compass-lang";
  const SUPPORTED = ["en", "tr"];
  const ok = (l) => SUPPORTED.includes(l);
  const store = (l) => { try { localStorage.setItem(KEY, l); } catch (e) { /* ignore */ } };
  let lang = null;
  try {
    const asked = new URLSearchParams(location.search).get("lang");
    if (ok(asked)) { lang = asked; store(asked); } else lang = localStorage.getItem(KEY);
  } catch (e) { /* ignore */ }
  if (!ok(lang)) lang = String(navigator.language || "en").toLowerCase().startsWith("tr") ? "tr" : "en";

  window.MC_LANG = lang;
  window.MC_I18N = window.MC_I18N || {};
  /** Switch language: remember it and reload (a ?lang= in the address would win, so drop it). */
  window.MC_setLang = function (l) {
    if (!ok(l)) return;
    store(l);
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) { url.searchParams.delete("lang"); location.replace(url.href); }
    else location.reload();
  };
})();
