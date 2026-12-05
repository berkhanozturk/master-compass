/* Document kinds for the checklist in "My applications".
 * The programme data lists documents as free text from the official pages. `classify` maps one such
 * line to the kinds of document an applicant prepares once and reuses (transcript, CV, ...).
 * A line can need several kinds; a line that matches none is programme-specific and stays on the card.
 */
(function (root) {
  const KINDS = [
    ["vpd", /\bVPD\b/],
    ["passport", /passport(?! photo)|photo ID|identity card|\bID card\b/i],
    ["photo", /passport photo|photograph/i],
    ["school", /school[- ]leaving|secondary school|high school|\bAbitur\b|university entrance qualification|\bHZB\b/i],
    ["bachelor", /bachelor'?s? (degree )?(certificate|diploma)|degree certificate|diploma supplement|(certificate|proof) of enrol+ment|enrol+ment certificate/i],
    ["transcript", /transcript/i],
    ["modules", /module (handbooks?|descriptions?|catalogue|manual)|course descriptions?|syllab/i],
    ["grading", /grading (scale|system|scheme)/i],
    ["translation", /translation/i],
    ["german", /German (language |[ABC][12] )?(proof|certificate|test|skills)|proof of German|\bDSH\b|TestDaF/i],
    ["english", /English (language |[ABC][12] |proficiency )?(proof|test|certificate|skills|confirmation)|proof of English|\bIELTS\b|\bTOEFL\b/i],
    ["cv", /\bCV\b|curriculum vitae|r[ée]sum[ée]/i],
    ["motivation", /motivation|statement of (academic )?purpose|personal statement|letter of application|\bessay\b/i],
    ["reference", /reference|recommendation/i],
    ["test", /\bGMAT\b|\bGRE\b|TM-WISO|\bGTEBS\b/i],
    ["work", /work experience|internship|employment|practical experience/i],
  ];
  const ORDER = KINDS.map(([k]) => k);
  // "Language certificate" without a language: the proof for the programme's teaching language.
  const GENERIC_LANGUAGE = /language (certificate|proof|skills|requirement)/i;
  // Not needed by every applicant: optional extras, things handed in after admission, country-specific papers.
  const CONDITIONAL = /^(optional|later|if applicable|where applicable)\b|\bAPS\b|if (applicable|available|required|needed)\b|\(optional\)|by the end of|after admission/i;

  /** → { kinds: string[], conditional: boolean } for one document line of programme `p`. */
  function classify(text, p) {
    const kinds = KINDS.filter(([, re]) => re.test(text)).map(([k]) => k);
    if (!kinds.includes("english") && !kinds.includes("german") && GENERIC_LANGUAGE.test(text)) {
      const lang = (p && p.languageKey) || "";
      if (/German/.test(lang)) kinds.push("german");
      if (/English/.test(lang) || !/German/.test(lang)) kinds.push("english");
    }
    return { kinds, conditional: CONDITIONAL.test(text) };
  }

  const api = { ORDER, classify };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MC_DOCS = api;
})(typeof window !== "undefined" ? window : globalThis);
