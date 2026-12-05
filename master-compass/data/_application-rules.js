/* Application facts used by the "My applications" summary. Checked 2026-12-05.
 * Loaded after every university file; it adds three optional fields (see SCHEMA.md):
 *   application.uniAssist, application.limit, fees.application
 * The facts come from the route, note and fee texts already in the university files.
 */
(function () {
  const programs = window.PROGRAMS || [];
  /** Patch every programme whose id starts with one of the prefixes or equals one of the ids. */
  function each(keys, fn) {
    const used = new Set();
    programs.forEach((p) => {
      const hit = keys.find((k) => (k.endsWith("-") ? p.id.startsWith(k) : p.id === k));
      if (hit) { used.add(hit); fn(p); }
    });
    keys.filter((k) => !used.has(k)).forEach((k) => { throw new Error(`_application-rules.js: no programme matches "${k}"`); });
  }
  const uniAssist = (value, keys) => each(keys, (p) => { p.application = { ...p.application, uniAssist: value }; });
  const limit = (group, max, label, keys) => each(keys, (p) => { p.application = { ...p.application, limit: { group, max, label } }; });
  const appFee = (fee, keys) => each(keys, (p) => { p.fees = { ...p.fees, application: fee }; });

  // The whole application goes through uni-assist (no VPD step): the uni-assist handling fee applies.
  uniAssist("apply", [
    "hwr-", "hsrw-", "lei-", "upb-", "pas-", "tudo-",
    "kiel-economics", "kiel-quantitative-economics", "kiel-environmental-resource-economics", "kiel-quantitative-finance",
    "ude-bwl-accounting-finance", "ude-bwl-finance-data-analytics", "ude-bwl-management-economics", "ude-bwl-management-marketing",
    "ude-bwl-supply-chain-logistics", "ude-eaf", "ude-vwl", "ude-maerkte-unternehmen", "ude-gesundheitsoekonomik",
    "ude-medizinmanagement", "ude-wirtschaftsinformatik", "ude-econometrics",
    "tud-ma-pie",
  ]);
  // Through the uni-assist portal, but the university states that applicants pay no fee.
  uniAssist("free", ["gu-"]);
  // The pages do not say clearly whether uni-assist is part of the route.
  uniAssist("unclear", ["hu-", "kiel-business-administration", "tud-ma-bwl"]);

  // How many programmes one applicant may apply to in the same group and round.
  limit("uzk-wiso", 3, "University of Cologne (WiSo faculty)", [
    "uzk-ba-", "uzk-cems", "uzk-bae", "uzk-economics", "uzk-economic-research", "uzk-information-systems", "uzk-health-economics",
  ]);
  limit("hwr", 3, "HWR Berlin", ["hwr-"]);
  limit("fau", 3, "FAU Erlangen-Nürnberg", ["fau-"]);
  limit("uhh", 1, "University of Hamburg", ["uhh-"]);

  // Fee the school itself charges per application (EUR).
  appFee({ amount: 100, nonEUOnly: true }, ["fau-"]);
  appFee({ amount: 100 }, ["fs-", "whu-"]);
  appFee({ amount: 75, note: "Waived if you attend an ESMT Open House or Coffee Chat." }, ["esmt-"]);
})();
