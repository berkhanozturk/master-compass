(function () {
  "use strict";

  const PROGRAMS = window.PROGRAMS || [];
  const META = window.PROGRAMS_META || {};
  const STORE_KEY = "master-compass-v1";

  // ---------- language ----------
  // i18n.js picks the language and loads the dictionaries. English is the source text:
  // a string missing from a dictionary is simply shown in English.
  const LANG = window.MC_LANG || "en";
  const DICT = (window.MC_I18N || {})[LANG] || {};
  const DATE_LOCALE = LANG === "tr" ? "tr-TR" : "en-GB";
  /** Tag for UI text: a template "Closes in ${n}" tagged with T looks up the key "Closes in {0}". */
  function T(strings, ...vals) {
    const key = strings.reduce((acc, part, i) => acc + "{" + (i - 1) + "}" + part);
    return (DICT[key] || key).replace(/\{(\d+)\}/g, (_, i) => vals[i]);
  }
  /** Text that comes from the data (intake, rule labels): translated if the dictionary knows it. */
  const tx = (text) => DICT[text] || text;

  const FIELD_LABELS = {
    management: T`Management`,
    finance: T`Finance`,
    marketing: T`Marketing`,
    accounting: T`Accounting & Tax`,
    "supply-chain": T`Supply Chain`,
    economics: T`Economics`,
    analytics: T`Analytics`,
    "information-systems": T`Information Systems`,
    health: T`Health`,
    sustainability: T`Sustainability`,
    entrepreneurship: T`Entrepreneurship & Innovation`,
  };
  const CAT_LABELS = {
    business: T`Business admin.`,
    economics: T`Economics`,
    math: T`Mathematics`,
    statistics: T`Statistics`,
    informatics: T`Informatics`,
    accounting: T`Accounting / finance / tax`,
    engineering: T`Engineering / natural sciences`,
  };
  const CEFR = ["none", "A1", "A2", "B1", "B2", "C1", "C2"];
  const STATUS = {
    eligible: { label: T`You meet the requirements`, tab: T`Eligible`, icon: "✓", rank: 0 },
    action: { label: T`Almost: action needed`, tab: T`Almost there`, icon: "!", rank: 1 },
    incomplete: { label: T`Complete your profile`, tab: T`Profile incomplete`, icon: "…", rank: 2 },
    no: { label: T`Not eligible yet`, tab: T`Not eligible yet`, icon: "✕", rank: 3 },
  };

  const DEFAULT_PROFILE = {
    field: "business",
    gradeSource: "calc",
    vpdGrade: "",
    gradeScale: "tr4",
    grade: "",
    gradeMin: "2.00",
    totalEcts: "240",
    finished: "no",
    completedEcts: "",
    "ects.business": "",
    "ects.economics": "",
    "ects.math": "",
    "ects.statistics": "",
    "ects.informatics": "",
    "ects.accounting": "",
    "ects.engineering": "",
    citizenship: "nonEU",
    englishType: "none",
    englishScore: "",
    german: "none",
    testType: "none",
    testScore: "",
  };
  const DEFAULT_FILTERS = { search: "", city: "", uni: "", lang: "", tuition: "", sort: "deadline", fields: [], notest: false, nogerman: false, private: false, inst: "", status: "" };
  const STATUS_ORDER = ["eligible", "action", "incomplete", "no"];
  const TAB_HINTS = {
    eligible: T`Programmes where you meet every requirement we can check. Open a card for documents and deadlines.`,
    action: T`You meet the subject requirements, but something is still missing, e.g. a language certificate or a credit count to confirm.`,
    incomplete: T`Fill in the missing parts of your profile to see whether you qualify.`,
    no: T`A hard requirement is not met yet. Each card shows what is missing.`,
    saved: T`Programmes you decided to apply to, sorted by deadline. Filters don't apply here.`,
    skipped: T`Programmes you ruled out. They are hidden from the other tabs. Restore one to bring it back.`,
  };
  // uni-assist handling fees per semester (uni-assist.de "Pay & submit", checked 2026-12-05):
  // the first chosen course costs UA_FIRST, each further one UA_NEXT. A VPD request costs the same.
  const UA_FIRST = 75, UA_NEXT = 30;

  // ---------- storage (best effort) ----------
  // How far a chosen application is. The user sets it; nothing is checked against a portal.
  const STAGES = ["preparing", "submitted", "admitted", "waitlist", "rejected"];
  const STAGE_LABELS = { preparing: T`Preparing`, submitted: T`Submitted`, admitted: T`Admitted`, waitlist: T`Waiting list`, rejected: T`Rejected` };
  const stageOf = (id) => state.progress[id] || "preparing";

  // Document kinds the applicant prepares once and reuses (see docs.js). `state.docs` = the kinds that are ready.
  const DOCS = window.MC_DOCS;
  const DOC_LABELS = {
    vpd: T`VPD from uni-assist`, passport: T`Passport`, photo: T`Passport photo`, school: T`School-leaving certificate`,
    bachelor: T`Bachelor certificate or proof of enrolment`, transcript: T`Transcript of records`,
    modules: T`Module handbook or course descriptions`, grading: T`Grading scale of your university`,
    translation: T`Certified translations`, german: T`German certificate`, english: T`English certificate`, cv: T`CV`,
    motivation: T`Letter of motivation`, reference: T`Letters of recommendation`, test: T`GMAT, GRE or a similar test`,
    work: T`Proof of work experience`,
  };
  /** The document lines of a programme, each with its kinds and whether everything it needs is ready. */
  function docLines(p) {
    return p.documents.map((text) => {
      const c = DOCS.classify(text, p);
      return { text, ...c, ready: c.kinds.length > 0 && c.kinds.every((k) => state.docs.includes(k)) };
    });
  }
  /** Counts for one programme: required lines we can track, how many are ready, and lines only this programme has. */
  function docCount(p) {
    const req = docLines(p).filter((l) => !l.conditional);
    const tracked = req.filter((l) => l.kinds.length);
    return { total: tracked.length, ready: tracked.filter((l) => l.ready).length, own: req.length - tracked.length };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        const filters = { ...DEFAULT_FILTERS, ...d.filters };
        if (!["deadline", "opens", "tuition", "name"].includes(filters.sort)) filters.sort = "deadline";
        if (filters.status === "saved" || filters.status === "skipped") filters.status = ""; // always open on a results tab
        const list = (v) => (Array.isArray(v) ? v : []);
        // `saved` = programmes the user will apply to (the former shortlist); `skipped` = ruled out.
        // `progress` = how far each chosen application is (absent = still preparing).
        const progress = {};
        Object.entries(d.progress && typeof d.progress === "object" ? d.progress : {}).forEach(([id, st]) => {
          if (list(d.saved).includes(id) && STAGES.includes(st) && st !== "preparing") progress[id] = st;
        });
        return { profile: { ...DEFAULT_PROFILE, ...d.profile }, filters, saved: list(d.saved), skipped: list(d.skipped).filter((id) => !list(d.saved).includes(id)), progress, docs: list(d.docs).filter((k) => DOCS.ORDER.includes(k)) };
      }
    } catch (e) { /* ignore */ }
    return { profile: { ...DEFAULT_PROFILE }, filters: { ...DEFAULT_FILTERS }, saved: [], skipped: [], progress: {}, docs: [] };
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  const state = load();

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const num = (v) => {
    const n = parseFloat(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s) => parseDate(s).toLocaleDateString(DATE_LOCALE, { day: "numeric", month: "short", year: "numeric" });
  const daysUntil = (s) => Math.round((parseDate(s) - today()) / 86400000);
  const pad = (n) => String(n).padStart(2, "0");
  const addDays = (s, n) => {
    const d = parseDate(s);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const days = (n) => (n === 1 ? T`1 day` : T`${n} days`);
  /** Lower-case, accents removed (ö → o), so "Gottingen" finds "Göttingen". */
  const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // German spellings people type for the English city names used in the data.
  const CITY_ALIASES = { Munich: "München Muenchen", Cologne: "Köln Koeln", Nuremberg: "Nürnberg Nuernberg", Frankfurt: "Frankfurt am Main" };
  /** Search text for a programme: names, city (with aliases), fields, and ä/ö/ü also as ae/oe/ue. */
  function haystack(p) {
    const raw = [p.name, p.university, p.city, CITY_ALIASES[p.city] || "", p.fields.map((x) => FIELD_LABELS[x]).join(" ")].join(" ");
    return fold(raw) + " " + fold(raw.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss"));
  }

  // Negative credits make no sense: treat them as 0.
  function ectsOf(cat) { return Math.max(0, num(state.profile["ects." + cat]) || 0); }
  function hasAnyEcts() { return Object.keys(CAT_LABELS).some((c) => ectsOf(c) > 0); }

  /** German grade via the modified Bavarian formula. Returns null if not computable. */
  function germanGrade(p) {
    if (p.gradeSource === "vpd") {
      const v = num(p.vpdGrade);
      return v !== null && v >= 1 && v <= 4 ? v : null;
    }
    const g = num(p.grade);
    if (g === null) return null;
    if (p.gradeScale === "de") return g >= 1 && g <= 4 ? g : null;
    if (g < 0 || g > (p.gradeScale === "tr4" ? 4 : 100)) return null;
    const max = p.gradeScale === "tr4" ? 4 : 100;
    const min = num(p.gradeMin);
    if (min === null || min < 0 || min >= max) return null;
    const de = 1 + (3 * (max - g)) / (max - min);
    return Math.max(1, de);
  }
  /** Tells the user which grade input is missing or invalid. */
  function gradeMissingMsg() {
    const p = state.profile;
    if (p.gradeSource === "vpd") return T`Enter the grade from your uni-assist VPD (1.0–4.0).`;
    const g = num(p.grade);
    const max = p.gradeScale === "tr4" ? 4 : p.gradeScale === "100" ? 100 : 4;
    if (g === null) return T`Enter your GPA to see your German grade.`;
    if (p.gradeScale === "de") return T`Enter a passing German grade between 1.0 and 4.0.`;
    if (g < 0 || g > max) return T`Enter a GPA between 0 and ${max}.`;
    const min = num(p.gradeMin);
    if (min === null) return T`Enter the minimum grade needed to graduate.`;
    return T`The minimum grade to graduate must be between 0 and ${max}, and below your scale's best grade.`;
  }

  // uni-assist style: cut off after the first decimal
  const truncGrade = (g) => Math.floor(g * 10 + 1e-9) / 10;

  /** Tuition per semester that applies to this applicant (EU/EEA citizens pay none). */
  function tuitionFor(p) {
    const f = p.fees || {};
    if (f.tuitionAll) return state.profile.citizenship === "eu" ? f.tuitionAll : Math.max(f.tuitionAll, f.tuitionNonEU || 0);
    if (state.profile.citizenship === "eu") return 0;
    return f.tuitionNonEU || 0;
  }
  /**
   * The application window that applies to this applicant. `application` holds the non-EU dates;
   * an optional `application.eu` overrides them for EU/EEA citizens (opens: null = no opening date known).
   */
  function appFor(p) {
    const a = p.application;
    return state.profile.citizenship === "eu" && a.eu ? { ...a, ...a.eu, isEu: true } : a;
  }
  const fmtEuro = (n) => (LANG === "tr" ? Math.round(n).toLocaleString("tr-TR") + " €" : "€" + Math.round(n).toLocaleString("en-US"));
  /** Escaped text that ends with exactly one full stop (data strings may or may not have one). */
  const sentence = (s) => { const t = esc(String(s).trim()); return /[.!?]\)?$/.test(t) ? t : t + "."; };

  /** Evaluate one ECTS/grade condition against the profile. */
  function evalCond(c) {
    if (c.grade != null) {
      const de = germanGrade(state.profile);
      return { ...c, isGrade: true, have: de === null ? "–" : truncGrade(de).toFixed(1), ok: de !== null && truncGrade(de) <= c.grade + 1e-9 };
    }
    const total = num(state.profile.totalEcts) || 0;
    const min = c.minPctOfTotal ? Math.ceil((total * c.minPctOfTotal) / 100) : c.min;
    const have = c.cats.reduce((s, cat) => s + ectsOf(cat), 0);
    return { ...c, min, have, ok: have >= min };
  }
  function condText(c) {
    if (c.isGrade) return T`${tx(c.label)}: yours ${c.have}` + (c.ok ? " ✓" : " ✕");
    return `${tx(c.label)}: ${c.have}/${c.min}` + (c.ok ? " ✓" : " " + T`(${c.min - c.have} missing)`);
  }

  // ---------- evaluation ----------
  function evaluate(p) {
    const prof = state.profile;
    const checks = [];
    // detail = short text shown on the card; more = extra context shown only in the details view.
    // full = replaces detail in the details view when the card shows a shortened version.
    // Labels are translated here; check-data.js collects them from the add("…", "Label", …) calls.
    const add = (s, label, detail, more, full) => checks.push({ s, label: tx(label), detail, more, full });

    // 1. Bachelor field
    const bf = p.bachelorFields;
    if (bf.standard.includes(prof.field)) add("ok", "Bachelor field", T`Your field is one of the standard routes into this programme.`);
    else if (bf.relatedAllowed) add("warn", "Bachelor field", T`Not a standard route; the committee decides case by case.`, bf.note);
    else add("fail", "Bachelor field", T`This programme does not accept your field of study.`);

    // 2. Subject-specific ECTS
    if (!p.ectsRules.length) {
      add("info", "Subject ECTS", p.ectsNote || T`No fixed subject minimums.`);
    } else if (!hasAnyEcts()) {
      add("pending", "Subject ECTS", T`Enter your ECTS by subject to check this.`, T`Required: ${describeRules(p.ectsRules)}.`);
    } else {
      const results = p.ectsRules.map((alt) => alt.map(evalCond));
      const passing = results.find((alt) => alt.every((c) => c.ok));
      const shown = passing || results.reduce((best, alt) => (gap(alt) < gap(best) ? alt : best));
      const detail = shown.map(condText).join(" · ");
      if (passing) add("ok", "Subject ECTS", detail, p.ectsNote);
      else {
        // On the card, list only the conditions that are not met.
        const missing = shown.filter((c) => !c.ok).map(condText).join(" · ");
        const closest = results.length > 1 ? " " + T`(closest of ${results.length} options)` : "";
        add("fail", "Subject ECTS", missing + closest, p.ectsNote, detail + closest);
      }
    }

    // 3. Bachelor progress (partial degree)
    if (prof.finished !== "yes") {
      const total = num(prof.totalEcts) > 0 ? num(prof.totalEcts) : null, done = num(prof.completedEcts);
      const rule = p.partialMinEcts ? T`${p.partialMinEcts} ECTS` : T`${p.partialMinPct}% of your credits`;
      const need = p.partialMinEcts || (total ? Math.ceil((total * p.partialMinPct) / 100) : null);
      if (!p.partialMinEcts && !p.partialMinPct) add("info", "Credits completed", T`Check the official page for rules on applying before graduation.`);
      else if (done !== null && (done < 0 || (total && done > total))) add("pending", "Credits completed", T`Your completed ECTS don't fit your total. Check both numbers.`);
      else if (!need || done === null) add("pending", "Credits completed", T`You can apply before graduating with at least ${rule}. Enter your completed ECTS.`);
      else if (done >= need) add("ok", "Credits completed", T`${done}/${total || "?"} ECTS done. ${need} are required when you apply.`);
      else add("warn", "Credits completed", T`${done}/${total || "?"} ECTS done. You need ${need} (${rule}) by the time you apply.`);
    }

    // 4. Grade
    const de = germanGrade(prof);
    if (de === null) add("pending", "Grade", gradeMissingMsg(), p.grade.selection);
    else if (de > 4) add("fail", "Grade", T`Your grade converts to ${de.toFixed(1)}, which is below passing (4.0).`);
    else {
      // German universities cut the grade after the first decimal (2.46 → 2.4) before comparing.
      const dt = truncGrade(de);
      const g = dt.toFixed(1);
      const m = p.grade.min;
      const minTxt = m == null ? "" : Number.isInteger(Math.round(m * 100) / 10) ? m.toFixed(1) : m.toFixed(2);
      if (m != null && dt > m + 1e-9) add("fail", "Grade", T`Your German grade ≈ ${g}. The minimum is ${minTxt}.`);
      else if (p.grade.historicalCutoff && dt > p.grade.historicalCutoff + 1e-9)
        add("warn", "Grade", T`Your ${g} is weaker than the lowest admitted grade last time (${p.grade.historicalCutoff.toFixed(1)}).`, `${p.grade.historicalNote} ${p.grade.selection}`);
      else add("info", "Grade", T`Your German grade ≈ ${g}. ${p.grade.selection}${p.grade.historicalNote ? " " + p.grade.historicalNote : ""}`);
    }
    if (p.grade.testNeeded && !p.test.accepted.some((a) => prof.testType !== "none" && a.startsWith(prof.testType)))
      add("warn", "Score cut-off", T`Last year's cut-off for non-EU applicants could not be reached with the grade alone. Plan for ${p.test.accepted.join(" " + T`or` + " ")}.`);

    // 4b. Bonus points in the selection score (not a requirement)
    (p.bonusRules || []).forEach((b) => {
      const conds = b.conds.map(evalCond);
      if (!hasAnyEcts()) add("info", "Selection bonus", T`${tx(b.label)}: +${b.points} points if you have ${conds.map((c) => `${tx(c.label)} ≥${c.min}`).join(", ")}.`);
      else if (conds.every((c) => c.ok)) add("ok", "Selection bonus", T`You get +${b.points} points for ${tx(b.label)}. ${conds.map(condText).join(" · ")}`);
      else add("info", "Selection bonus", T`You miss +${b.points} points for ${tx(b.label)}. ${conds.map(condText).join(" · ")}`);
    });

    // 5. English
    const en = p.english;
    const enReq = en.ielts != null || en.toefl != null
      ? `${en.cefr === "English proof" ? "" : en.cefr + ": "}${[en.ielts != null ? "IELTS " + en.ielts.toFixed(1) : "", en.toefl != null ? "TOEFL iBT " + en.toefl : ""].filter(Boolean).join(" / ")}`
      : T`${en.cefr} (see the official page for accepted tests)`;
    const score = num(prof.englishScore);
    const lim = limitsFor("englishScore", prof);
    const badScore = score !== null && !!rangeError("englishScore", prof);
    if (en.cefr === "none") add("ok", "English", en.note || T`No English certificate required for admission.`);
    else if (badScore) add("pending", "English", T`Enter a valid score (${lim.min}–${lim.max}).`);
    else if (prof.englishType === "toeflBand") {
      // The 2026 TOEFL band scale (1–6) is aligned with CEFR A1–C2.
      const needIdx = CEFR.indexOf(en.cefr);
      if (score === null) add("pending", "English", T`Enter your TOEFL band score. Required: ${enReq}.`);
      else if (needIdx < 1) add("info", "English", T`TOEFL band ${score}. Check on the official page whether the new band scale is accepted. ${en.note || ""}`);
      else if (Math.floor(score) >= needIdx) add("ok", "English", T`TOEFL band ${score} ≈ ${CEFR[Math.min(6, Math.floor(score))]}, which meets ${en.cefr}. Check that the programme already accepts the new band scale.`);
      else add("warn", "English", T`TOEFL band ${score} ≈ ${CEFR[Math.max(1, Math.floor(score))]}, below the required ${en.cefr}.`);
    } else if (prof.englishType === "ielts" || prof.englishType === "toefl") {
      const min = prof.englishType === "ielts" ? en.ielts : en.toefl;
      const name = prof.englishType === "ielts" ? "IELTS" : "TOEFL";
      if (score === null) add("pending", "English", T`Enter your ${name} score. Required: ${enReq}.`);
      else if (min == null) add("info", "English", T`${name} ${score}. The programme page doesn't state a minimum ${name} score. ${en.note || ""}`);
      else if (score >= min) add("ok", "English", T`${name} ${score} meets the requirement (min. ${min}).`);
      else add("warn", "English", T`${name} ${score} is below the minimum of ${min}. A retake is needed.`);
    } else if (prof.englishType === "medium") {
      if (en.englishMedium === "yes") add("ok", "English", T`An English-taught bachelor is accepted as proof. You need an official confirmation from your university.`);
      else if (en.englishMedium === "conditional") add("warn", "English", T`An English-taught bachelor counts only under conditions.`, en.note);
      else add("warn", "English", T`An English-taught bachelor is not accepted as proof here. You need ${enReq}.`, en.note);
    } else add("warn", "English", T`Proof needed: ${enReq}.`);

    // 6. German
    if (p.german) {
      const have = CEFR.indexOf(prof.german), need = CEFR.indexOf(p.german.cefr);
      if (have >= need) add("ok", "German", T`${p.german.cefr} required. Your level matches.`, p.german.note);
      else add("fail", "German", T`${p.german.cefr} certificate required.`, p.german.note);
    } else add("ok", "German", T`No German required for admission.`);

    // 7. Aptitude test
    const t = p.test;
    const hasTest = prof.testType !== "none";
    const accepted = t.accepted.some((a) => a.startsWith(prof.testType));
    if (t.status === "required") {
      // We only know which test the user took, not section scores, so a pass can't be confirmed.
      if (hasTest && accepted) add("info", "GMAT / GRE", T`Required. ${prof.testType} is accepted; compare your scores with the minimums.`, t.note);
      else add("warn", "GMAT / GRE", T`Required: ${t.accepted.join(", ")}.`, t.note);
    } else if (t.status === "optional") {
      if (hasTest && accepted) add("ok", "GMAT / GRE", T`Optional. Your ${prof.testType} will count. ${t.note}`);
      else if (hasTest) add("info", "GMAT / GRE", T`Optional, but ${prof.testType} is not accepted here (only ${t.accepted.join(", ")}). ${t.note}`);
      else add("info", "GMAT / GRE", T`Optional (${t.accepted.join(", ")}). ${t.note}`);
    } else if (t.status === "conditional") {
      add("info", "GMAT / GRE", t.note);
    } else add("ok", "GMAT / GRE", T`Not needed.`, t.note && !/^GMAT\/GRE not mentioned\.?$/i.test(t.note) ? t.note : "");

    // 8. Tuition
    const fee = tuitionFor(p);
    if (fee > 0) add("info", "Tuition", (p.fees.tuitionAll ? T`${fmtEuro(fee)} per semester (about ${fmtEuro(fee * (p.semesters || 4))} in total).` : T`${fmtEuro(fee)} per semester for non-EU students (about ${fmtEuro(fee * (p.semesters || 4))} in total).`), p.fees.tuitionNote);

    // 9. Deadline
    const a = appFor(p);
    const left = daysUntil(a.deadline);
    if (left < 0) add("fail", "Deadline", T`The deadline (${fmtDate(a.deadline)}) has passed for this cycle.`);
    if (a.vpd) {
      const weeks = a.vpdWeeks || 8;
      const vpdBy = addDays(a.deadline, -7 * weeks);
      const vLeft = daysUntil(vpdBy);
      if (left >= 0) {
        if (vLeft < 0) add("warn", "VPD (uni-assist)", T`A VPD takes about ${weeks} weeks. The safe date to request it (${fmtDate(vpdBy)}) has passed, so request it immediately.`);
        else add("info", "VPD (uni-assist)", T`Request your VPD from uni-assist by ${fmtDate(vpdBy)} (about ${weeks} weeks before the deadline).`);
      }
    }

    const has = (s) => checks.some((c) => c.s === s);
    const status = has("fail") ? "no" : has("pending") ? "incomplete" : has("warn") ? "action" : "eligible";
    return { status, checks };
  }

  function gap(alt) { return alt.reduce((s, c) => s + (c.isGrade ? (c.ok ? 0 : 10) : Math.max(0, c.min - c.have)), 0); }
  function describeCond(c) {
    if (c.grade != null) return `${tx(c.label)} (≤ ${c.grade.toFixed(1)})`;
    if (c.minPctOfTotal) return T`${tx(c.label)} ≥ ${c.minPctOfTotal}% of your total ECTS`;
    return `${tx(c.label)} ≥${c.min}`;
  }
  function describeRules(rules) {
    return rules.map((alt) => alt.map(describeCond).join(", ")).join(" " + T`OR` + " ");
  }

  // ---------- rendering ----------
  function renderMeta() {
    const pub = PROGRAMS.filter((p) => !p.private), priv = PROGRAMS.filter((p) => p.private);
    const schools = (list) => new Set(list.map((p) => p.university)).size;
    const privTxt = priv.length ? " " + T`(+${priv.length} at ${schools(priv)} private schools)` : "";
    $("#meta").textContent = T`${pub.length} programmes at ${schools(pub)} public schools${privTxt} · ${tx(META.cycle || "")} · updated ${fmtDate(META.lastUpdated || "2026-01-01")}`;
  }

  function renderGradeOut() {
    const el = $("#grade-out");
    const de = germanGrade(state.profile);
    if (state.profile.gradeSource === "vpd") {
      el.classList.add("show");
      el.innerHTML = de === null
        ? T`Enter the grade from your VPD (between 1.0 and 4.0).`
        : T`Using your uni-assist grade <strong>${truncGrade(de).toFixed(1)}</strong> <span class="muted">(1.0 is best)</span>`;
      return;
    }
    if (de === null) {
      const g = num(state.profile.grade);
      el.classList.toggle("show", g !== null);
      el.textContent = g !== null ? gradeMissingMsg() : "";
      return;
    }
    if (state.profile.gradeScale === "de") {
      el.classList.add("show");
      el.innerHTML = T`German grade <strong>${truncGrade(de).toFixed(1)}</strong>`;
      return;
    }
    el.classList.add("show");
    el.innerHTML = de > 4
      ? T`This grade is below the minimum passing grade.`
      : T`German grade ≈ <strong>${truncGrade(de).toFixed(1)}</strong><br/><span class="muted">Calculated ${de.toFixed(2)}; universities cut it after the first decimal. 1.0 is best.</span>`;
  }

  /**
   * Allowed values for each number field: min, max, decimals (dec), half steps (half),
   * the spinner step (spin) and a name used in messages. null = no limit for this choice.
   */
  function limitsFor(key, p = state.profile) {
    const total = num(p.totalEcts);
    const maxEcts = total > 0 && total <= MAX_ECTS ? total : MAX_ECTS;
    if (key === "englishScore") return {
      ielts: { min: 0, max: 9, dec: 1, half: true, name: T`IELTS bands` },
      toefl: { min: 0, max: 120, dec: 0, name: T`TOEFL iBT scores` },
      toeflBand: { min: 1, max: 6, dec: 1, half: true, name: T`TOEFL iBT bands` },
    }[p.englishType] || null;
    if (key === "testScore") return {
      GMAT: { min: 200, max: 805, dec: 0, name: T`GMAT total scores` },
      GRE: { min: 260, max: 340, dec: 0, name: T`GRE total scores (verbal + quant)` },
      GTEBS: { min: 70, max: 130, dec: 0, name: T`GTEBS test values` },
    }[p.testType] || null;
    if (key === "vpdGrade") return { min: 1, max: 4, dec: 1, fix: 1, spin: 0.1, name: T`VPD grades` };
    if (key === "grade" || key === "gradeMin") return {
      tr4: { min: 0, max: 4, dec: 2, fix: 2, spin: 0.01, name: T`Grades on the 4.00 scale` },
      100: { min: 0, max: 100, dec: 2, spin: 1, name: T`Grades on the 100-point scale` },
      de: { min: 1, max: 4, dec: 2, fix: 1, spin: 0.1, name: T`Passing German grades` },
    }[p.gradeScale] || null;
    if (key === "totalEcts") return { min: 1, max: MAX_ECTS, dec: 1, name: T`Bachelor credits` };
    if (key === "completedEcts") return { min: 0, max: maxEcts, dec: 1, name: T`Completed credits`, over: total > 0 && total <= MAX_ECTS ? T`Can't be more than your total ECTS (${total}).` : "" };
    if (key.startsWith("ects.")) return { min: 0, max: maxEcts, dec: 1, name: T`Subject credits`, over: total > 0 && total <= MAX_ECTS ? T`Can't be more than your total ECTS (${total}).` : "" };
    return null;
  }
  const MAX_ECTS = 360; // longest bachelor-level programmes (e.g. medicine) have 360 ECTS
  const fmtLimit = (L, v) => (L.fix ? v.toFixed(L.fix) : String(v));

  /** Why a just-typed value is refused (above max, negative, too many decimals, off-step), or "". */
  function refuseReason(key, raw) {
    const L = limitsFor(key);
    const v = num(raw);
    if (!L || v === null) return "";
    if (v < 0) return T`Negative numbers aren't possible here.`;
    if (v > L.max) return L.over || T`${L.name} go up to ${fmtLimit(L, L.max)}.`;
    const decimals = (String(raw).split(".")[1] || "").length;
    if (decimals > L.dec) return L.dec === 0 ? T`${L.name} are whole numbers.` : L.dec > 1 ? T`Use at most ${L.dec} decimals.` : T`Use at most 1 decimal.`;
    if (L.half && !Number.isInteger(v * 2)) return T`${L.name} go in steps of 0.5.`;
    return "";
  }

  /** Message if a stored value is outside its allowed range (e.g. below the minimum), else "". */
  function rangeError(key, p = state.profile) {
    const L = limitsFor(key, p);
    const v = num(p[key]);
    if (!L || v === null) return "";
    if (v < L.min || v > L.max) return T`${L.name} go from ${fmtLimit(L, L.min)} to ${fmtLimit(L, L.max)}.`;
    if (L.half && !Number.isInteger(v * 2)) return T`${L.name} go in steps of 0.5.`;
    if (key === "testScore" && p.testType === "GMAT" && v % 5 !== 0) return T`GMAT totals end in 0 (classic exam, 200–800) or 5 (Focus Edition, 205–805).`;
    return "";
  }
  const englishScoreError = () => rangeError("englishScore");

  // Where each field's inline message goes.
  const errBox = (key) => key.startsWith("ects.") ? "#ects-err" : ({
    englishScore: "#english-err", testScore: "#test-err", vpdGrade: "#vpd-err",
    grade: "#grade-err", gradeMin: "#grade-err", totalEcts: "#credits-err", completedEcts: "#credits-err",
  }[key] || null);
  // A refused keystroke shows its reason for a few seconds, then the normal message returns.
  let flashTimer = null;
  function flashErr(key, msg) {
    const sel = errBox(key);
    if (!sel) return;
    $(sel).textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(syncFormVisibility, 4000);
  }
  // Don't nag about a too-low value while it is still being typed (6 → 60 → 605).
  const typing = (key) => document.activeElement?.dataset?.key === key;

  function syncFormVisibility() {
    const p = state.profile;
    // Inline input problems, shown right under the field instead of only on the cards.
    clearTimeout(flashTimer);
    $("#english-err").textContent = typing("englishScore") ? "" : englishScoreError();
    $("#test-err").textContent = typing("testScore") ? "" : rangeError("testScore");
    $("#vpd-err").textContent = $("#grade-err").textContent = $("#ects-err").textContent = "";
    // Keep the browser's own min/max/step (spinner arrows, keyboard) in line with the limits.
    document.querySelectorAll('input[type="number"][data-key]').forEach((inp) => {
      const L = limitsFor(inp.dataset.key);
      if (!L) return;
      inp.min = L.min;
      inp.max = L.max;
      inp.step = L.half ? 0.5 : L.dec === 0 ? 1 : L.spin || 1;
    });
    const tot = num(p.totalEcts), done = num(p.completedEcts);
    $("#credits-err").textContent =
      tot !== null && tot <= 0 ? T`Total ECTS must be more than 0.` :
      done !== null && done < 0 ? T`Completed ECTS can't be negative.` :
      tot && done !== null && done > tot ? T`Completed ECTS can't be more than your total (${tot}).` : "";
    const vpd = p.gradeSource === "vpd";
    $(".vpd-wrap").hidden = !vpd;
    $(".calc-wrap").hidden = vpd;
    $(".grade-min-wrap").hidden = p.gradeScale === "de";
    const sum = ["business", "economics", "math", "statistics", "informatics", "engineering"].reduce((s, c) => s + ectsOf(c), 0);
    const acc = ectsOf("accounting"), bus = ectsOf("business");
    const total = num(p.totalEcts) || 0;
    const warns = [];
    if (Object.keys(CAT_LABELS).some((c) => (num(p["ects." + c]) || 0) < 0)) warns.push(T`negative numbers count as 0`);
    if (acc > bus) warns.push(T`accounting/finance/tax (${acc}) can't be more than business (${bus})`);
    if (total && sum > total) warns.push(T`more than your total bachelor ECTS (${total})`);
    $("#ects-total").innerHTML = sum || warns.length
      ? T`Subject credits entered: <strong>${sum}</strong> ECTS` + (warns.length ? ` <span class="warn-text">· ${esc(warns.join("; "))}</span>` : "")
      : "";
    $(".completed-wrap").style.display = p.finished === "yes" ? "none" : "";
    const showEn = p.englishType === "ielts" || p.englishType === "toefl" || p.englishType === "toeflBand";
    $(".english-score-wrap").style.visibility = showEn ? "visible" : "hidden";
    $(".test-score-wrap").style.visibility = p.testType !== "none" ? "visible" : "hidden";
    $("#grade-min-hint").textContent = p.gradeScale === "100"
      ? T`From your Diploma Supplement (4.2). Usually 50 or 60 on the 100-point scale.`
      : T`From your Diploma Supplement (4.2). Usually 2.00 on the 4.00 scale.`;
    const gradeInput = $('[data-key="grade"]');
    gradeInput.placeholder = p.gradeScale === "tr4" ? T`e.g. 3.20` : p.gradeScale === "100" ? T`e.g. 78` : T`e.g. 2.3`;
    $('[data-key="englishScore"]').placeholder = { ielts: T`0–9, e.g. 6.5`, toefl: T`0–120, e.g. 90`, toeflBand: T`1–6, e.g. 4.5` }[p.englishType] || "";
    $('[data-key="testScore"]').placeholder = { GMAT: T`200–805, e.g. 605`, GRE: T`260–340, e.g. 315`, GTEBS: T`70–130, e.g. 105` }[p.testType] || "";
  }

  function filtered() {
    const f = state.filters;
    // Every word must match somewhere (order and punctuation don't matter).
    const words = fold(f.search).split(/[\s,.;/()-]+/).filter(Boolean);
    return PROGRAMS.map((p) => ({ p, ev: evaluate(p) }))
      .filter(({ p, ev }) => {
        if (words.length) { const h = haystack(p); if (!words.every((w) => h.includes(w))) return false; }
        if (f.city && p.city !== f.city) return false;
        if (f.uni && p.university !== f.uni) return false;
        if (f.lang && p.languageKey !== f.lang) return false;
        if (f.fields.length && !p.fields.some((x) => f.fields.includes(x))) return false;
        if (f.notest && (p.test.status === "required" || p.test.status === "conditional" || p.grade.testNeeded)) return false;
        if (f.nogerman && p.german) return false;
        if (f.tuition !== "" && tuitionFor(p) > Number(f.tuition)) return false;
        // Picking a private school by name in the location filter includes it even if the box is unticked.
        if (p.private && !f.private && f.uni !== p.university) return false;
        if (f.inst && (p.institutionType || "university") !== f.inst) return false;
        return true;
      })
      .sort((a, b) => {
        // Closed windows go last whatever the sort order: they can't be acted on in this cycle.
        const A = appFor(a.p), B = appFor(b.p);
        const closed = (x) => (daysUntil(x.deadline) < 0 ? 1 : 0);
        if (closed(A) !== closed(B)) return closed(A) - closed(B);
        if (f.sort === "deadline") return A.deadline.localeCompare(B.deadline);
        if (f.sort === "name") return a.p.name.localeCompare(b.p.name);
        if (f.sort === "opens") return (A.opens || A.deadline).localeCompare(B.opens || B.deadline);
        if (f.sort === "tuition") return tuitionFor(a.p) - tuitionFor(b.p) || STATUS[a.ev.status].rank - STATUS[b.ev.status].rank;
        return STATUS[a.ev.status].rank - STATUS[b.ev.status].rank || A.deadline.localeCompare(B.deadline);
      });
  }

  /**
   * "What would unlock the most programmes?" Re-evaluates the filtered programmes with one
   * missing item added (English, German, GMAT) and counts how many would become eligible.
   */
  function unlockHints(all) {
    const prof = state.profile;
    if (!hasAnyEcts() || germanGrade(prof) === null) return [];
    const scenarios = [];
    if (prof.englishType === "none") scenarios.push({ text: T`An English certificate (IELTS 7.0)`, patch: { englishType: "ielts", englishScore: "7" } });
    if (prof.testType === "none") scenarios.push({ text: T`A GMAT score`, patch: { testType: "GMAT" } });
    if (CEFR.indexOf(prof.german) < CEFR.indexOf("C1")) scenarios.push({ text: T`German C1 (DSH-2 / TestDaF 4×4)`, patch: { german: "C1" } });
    const open = all.filter(({ ev }) => ev.status !== "eligible");
    const saved = state.profile;
    const res = scenarios.map((s) => {
      state.profile = { ...saved, ...s.patch };
      const n = open.filter(({ p }) => evaluate(p).status === "eligible").length;
      state.profile = saved;
      return { text: s.text, n };
    });
    return res.filter((r) => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 2);
  }

  /** How uni-assist is involved: "vpd", "apply", "free", "unclear" or "" (own portal only). */
  const uniAssistRoute = (p) => (p.application.vpd ? "vpd" : p.application.uniAssist || "");

  /**
   * What applying to the chosen programmes involves: fees due at application, the next dates,
   * how the applications split by route, and warnings (limits per university, closed windows,
   * requirements not met). `items` = [{ p, ev }].
   */
  function applicationPlan(items) {
    const eu = state.profile.citizenship === "eu";
    const route = { vpd: [], apply: [], free: [], unclear: [], "": [] };
    items.forEach((it) => route[uniAssistRoute(it.p)].push(it.p));
    // uni-assist counts chosen courses. A VPD is issued per university, so one request covers
    // every programme there (our reading of the VPD page; uni-assist does not spell it out).
    const vpdUnis = new Set(route.vpd.map((p) => p.university));
    const uaChoices = vpdUnis.size + route.apply.length;
    const uaFee = uaChoices ? UA_FIRST + UA_NEXT * (uaChoices - 1) : 0;
    const schoolFees = items.map(({ p }) => p.fees.application).filter((f) => f && !(f.nonEUOnly && eu));
    const schoolFee = schoolFees.reduce((s, f) => s + f.amount, 0);

    // Dates matter only for applications that are not sent yet.
    const todo = items.filter(({ p }) => stageOf(p.id) === "preparing");
    const open = todo.filter(({ p }) => daysUntil(appFor(p).deadline) >= 0);
    const byDate = (a, b) => a.date.localeCompare(b.date);
    const firstDeadline = open.map(({ p }) => ({ date: appFor(p).deadline, p })).sort(byDate)[0] || null;
    const firstVpd = open.filter(({ p }) => p.application.vpd)
      .map(({ p }) => ({ date: addDays(appFor(p).deadline, -7 * (p.application.vpdWeeks || 8)), p })).sort(byDate)[0] || null;

    const warnings = [];
    const groups = {};
    items.forEach(({ p }) => {
      const l = p.application.limit;
      if (l) (groups[l.group] = groups[l.group] || { ...l, n: 0 }).n++;
    });
    Object.values(groups).filter((g) => g.n > g.max).forEach((g) =>
      warnings.push(g.max === 1
        ? T`${g.label}: you chose ${g.n} programmes, but only 1 application is allowed per round.`
        : T`${g.label}: you chose ${g.n} programmes, but only ${g.max} applications are allowed per round.`));
    const count = (n) => (n === 1 ? T`1 programme` : T`${n} programmes`);
    const notMet = items.filter(({ ev }) => ev.status === "no").length;
    if (notMet) warnings.push(T`${count(notMet)}: a hard requirement is not met yet. See the cards below.`);
    const closed = todo.length - open.length;
    if (closed) warnings.push(T`${count(closed)}: the application window has closed for this intake.`);
    if (route.unclear.length) warnings.push(T`${[...new Set(route.unclear.map((p) => p.university))].join(", ")}: the pages do not say clearly whether uni-assist is used. If it is, add ${fmtEuro(UA_NEXT)} per programme.`);
    if (firstVpd && daysUntil(firstVpd.date) < 0) warnings.push(T`The safe date to request a VPD for ${firstVpd.p.university} has passed. Request it now.`);

    return {
      n: items.length, unis: new Set(items.map(({ p }) => p.university)).size,
      uaChoices, uaFee, schoolFee, waivable: schoolFees.some((f) => f.note),
      firstDeadline, firstVpd, warnings,
      stages: STAGES.map((k) => [items.filter(({ p }) => stageOf(p.id) === k).length, STAGE_LABELS[k]]).filter(([n]) => n),
      started: todo.length < items.length,
      // Kinds of document the applications still being prepared ask for, with the number of applications.
      docs: DOCS.ORDER.map((k) => ({ k, n: todo.filter(({ p }) => docLines(p).some((l) => !l.conditional && l.kinds.includes(k))).length })).filter((d) => d.n),
      routes: [
        [route.vpd.length, vpdUnis.size === 1 ? T`VPD from uni-assist first (1 university), then the university's own portal` : T`VPD from uni-assist first (${vpdUnis.size} universities), then the university's own portal`],
        [route.apply.length, T`application through uni-assist`],
        [route.free.length, T`uni-assist portal, no fee for you`],
        [route[""].length + route.unclear.length, T`the university's own portal`],
      ].filter(([n]) => n),
    };
  }

  /**
   * Dated steps for the chosen programmes whose window is still open: request the VPD, the portal
   * opening, the deadline. One VPD step per university (the earliest safe date); programmes of one
   * university that open or close on the same day share a step. Sorted by date.
   */
  function planSteps(items) {
    const ORDER = { vpd: 0, opens: 1, deadline: 2 };
    const steps = new Map();
    const put = (kind, date, p, approx) => {
      const key = [kind, p.university, kind === "vpd" ? "" : date].join("|");
      const s = steps.get(key);
      if (!s) { steps.set(key, { kind, date, university: p.university, programs: [p], approx: !!approx }); return; }
      s.programs.push(p);
      if (date < s.date) s.date = date;
    };
    items.forEach(({ p }) => {
      const a = appFor(p);
      if (stageOf(p.id) !== "preparing" || daysUntil(a.deadline) < 0) return;
      if (a.vpd) put("vpd", addDays(a.deadline, -7 * (a.vpdWeeks || 8)), p);
      if (a.opens && daysUntil(a.opens) > 0) put("opens", a.opens, p, a.opensApprox);
      put("deadline", a.deadline, p);
    });
    return [...steps.values()].sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind] || a.university.localeCompare(b.university));
  }
  const stepTitle = (s) =>
    s.kind === "vpd" ? T`Request the uni-assist VPD for ${s.university}` :
    s.kind === "opens" ? T`Application opens at ${s.university}` + (s.approx ? " " + T`(approx.)` : "") :
    T`Application deadline at ${s.university}`;

  /* ---------- calendar file (.ics, RFC 5545) ---------- */
  const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, "\\$&");
  const icsDate = (s) => s.replace(/-/g, "");
  /** Lines may be at most 75 octets; longer ones continue on the next line after a space. Never splits a character. */
  function icsFold(line) {
    const enc = new TextEncoder();
    const out = [];
    let cur = "", len = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; len = 0; }
      cur += ch; len += n;
    }
    out.push(cur);
    return out.join("\r\n ");
  }
  /** The plan steps as all-day calendar events with reminders. A VPD date that has passed moves to today. */
  function planIcs(items) {
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const todayStr = addDays(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, 0);
    const ALARMS = { vpd: ["-P3D"], opens: ["-P1D"], deadline: ["-P7D", "-P1D"] };
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Master Compass//Application plan//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsText(T`Master's applications`)}`];
    planSteps(items).forEach((s) => {
      const date = s.date < todayStr ? todayStr : s.date;
      const title = stepTitle(s);
      const url = (s.programs[0].sources[0] || {}).url || "";
      const desc = [
        s.programs.map((p) => p.name).join("\n"),
        s.kind === "vpd" ? T`uni-assist needs several weeks for a VPD. Request it by this date so it arrives before the deadline.` : "",
        s.approx ? T`The opening date is an estimate.` : "",
        T`Dates can change. Check the official page before you rely on this.`,
        url,
      ].filter(Boolean).join("\n\n");
      lines.push("BEGIN:VEVENT",
        `UID:${s.kind}-${s.programs.map((p) => p.id).join("+")}@master-compass`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${icsDate(date)}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(date, 1))}`,
        `SUMMARY:${icsText(title)}`,
        `DESCRIPTION:${icsText(desc)}`,
        "TRANSP:TRANSPARENT");
      if (url) lines.push(`URL:${url}`);
      ALARMS[s.kind].forEach((t) => lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(title)}`, `TRIGGER:${t}`, "END:VALARM"));
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }
  function downloadIcs(items) {
    const url = URL.createObjectURL(new Blob([planIcs(items)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "master-compass-plan.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function planHtml(items) {
    const pl = applicationPlan(items);
    const steps = planSteps(items);
    const total = pl.uaFee + pl.schoolFee;
    const feeParts = [pl.uaFee ? `uni-assist ${fmtEuro(pl.uaFee)}` : "", pl.schoolFee ? T`school fees ${fmtEuro(pl.schoolFee)}` : ""].filter(Boolean);
    const when = (d) => { const n = daysUntil(d.date); return n < 0 ? T`date has passed` : n === 0 ? T`today` : T`in ${days(n)}`; };
    const cell = (label, value, small) => `<div class="plan-cell"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(small)}</small></div>`;
    return `
<section class="plan" aria-label="${T`Your application plan`}">
  <div class="plan-grid">
    ${cell(T`Applications`, String(pl.n), pl.unis === 1 ? T`at 1 university` : T`at ${pl.unis} universities`)}
    ${cell(T`Fees to apply`, total ? fmtEuro(total) : T`None`, feeParts.join(" + ") || T`no application fees found`)}
    ${pl.firstVpd ? cell(T`Request VPD by`, fmtDate(pl.firstVpd.date), `${when(pl.firstVpd)} · ${pl.firstVpd.p.university}`) : ""}
    ${pl.firstDeadline ? cell(T`First deadline`, fmtDate(pl.firstDeadline.date), `${when(pl.firstDeadline)} · ${pl.firstDeadline.p.university}`) : ""}
  </div>
  ${pl.started ? `<p class="plan-progress"><span>${T`Where you stand:`}</span> ${pl.stages.map(([n, label]) => `<strong>${n}</strong> ${esc(label.toLowerCase())}`).join(" · ")}</p>` : ""}
  <ul class="plan-routes">${pl.routes.map(([n, text]) => `<li><strong>${n} ×</strong> ${esc(text)}</li>`).join("")}</ul>
  ${pl.warnings.length ? `<ul class="plan-warn">${pl.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
  ${pl.docs.length ? `<h4 class="plan-h">${T`Your documents`} <small>${T`${pl.docs.filter((d) => state.docs.includes(d.k)).length} of ${pl.docs.length} ready`}</small></h4>
  <ul class="vault">${pl.docs.map((d) => `<li><label><input type="checkbox" class="doc-check" data-kind="${d.k}"${state.docs.includes(d.k) ? " checked" : ""}/><span>${esc(DOC_LABELS[d.k])}</span><small>${d.n === 1 ? T`1 application` : T`${d.n} applications`}</small></label></li>`).join("")}</ul>
  <small class="plan-ics-note">${T`Tick a document when you have it in the form the universities ask for. Each card shows what is still missing for that programme. The files stay with you; nothing is uploaded here.`}</small>` : ""}
  ${steps.length ? `<h4 class="plan-h">${T`Your steps, in order`}</h4>
  <ol class="plan-steps">${steps.map((s) => `<li class="${daysUntil(s.date) < 0 ? "late" : ""}"><time datetime="${s.date}">${fmtDate(s.date)}</time><div><strong>${esc(stepTitle(s))}</strong><small>${esc(when(s))} · ${esc(s.programs.map((p) => p.name).join(", "))}</small></div></li>`).join("")}</ol>
  <a class="plan-ics plan-apply" href="apply.html">${T`Apply step by step`}</a>
  <button type="button" class="plan-ics" data-action="ics">${T`Add to calendar (.ics)`}</button>
  <small class="plan-ics-note">${T`Downloads a calendar file with these dates and reminders. Open it to add them to your phone or computer calendar.`}</small>` : ""}
  <p class="plan-note">${pl.uaChoices ? T`uni-assist charges ${fmtEuro(UA_FIRST)} for the first choice in a semester and ${fmtEuro(UA_NEXT)} for each further one; one VPD per university is assumed.` + " " : ""}${pl.waivable ? T`Some school fees can be waived (see the card).` + " " : ""}${T`Tuition, the semester contribution, test and translation costs are not included. You create the accounts, pay and submit yourself.`}</p>
</section>`;
  }

  function renderList() {
    const skippedIds = new Set(state.skipped);
    const everything = filtered();
    const all = everything.filter(({ p }) => !skippedIds.has(p.id));
    const hints = unlockHints(all);
    $("#unlock").innerHTML = hints.length
      ? T`<strong>Biggest next step:</strong>` + " " + hints.map((h) => (h.n === 1 ? T`${esc(h.text)} would make <strong>1</strong> more programme eligible` : T`${esc(h.text)} would make <strong>${h.n}</strong> more programmes eligible`)).join(". ") + "."
      : "";
    const counts = { eligible: 0, action: 0, incomplete: 0, no: 0 };
    all.forEach(({ ev }) => counts[ev.status]++);

    // Shown tab: the user's choice if it has programmes, otherwise the first non-empty one.
    // The user's choice is kept, so it comes back when filters change again.
    // "My applications" and "Skipped" ignore filters: they always show every decided programme.
    const decided = (ids) => {
      const set = new Set(ids);
      return PROGRAMS.filter((p) => set.has(p.id)).map((p) => ({ p, ev: evaluate(p) }))
        .sort((a, b) => appFor(a.p).deadline.localeCompare(appFor(b.p).deadline));
    };
    const saved = decided(state.saved), skipped = decided(state.skipped);
    counts.saved = saved.length;
    counts.skipped = skipped.length;

    const chosen = state.filters.status;
    const sel = chosen && counts[chosen] ? chosen : STATUS_ORDER.find((k) => counts[k]) || null;
    renderList.shown = sel;
    const own = sel === "saved" || sel === "skipped";

    const tab = (k, label) => `<button type="button" role="tab" id="tab-${k}" aria-controls="list" class="status-tab ${k}" data-status="${k}" aria-selected="${k === sel}" tabindex="${k === sel ? 0 : -1}" ${counts[k] ? "" : "disabled"}>${esc(label)}<span class="st-count">${counts[k]}</span></button>`;
    $("#status-tabs").innerHTML =
      STATUS_ORDER.filter((k) => k !== "incomplete" || counts.incomplete).map((k) => tab(k, STATUS[k].tab)).join("") +
      `<span class="tab-sep" aria-hidden="true"></span>` + tab("saved", T`✓ My applications`) +
      (counts.skipped ? tab("skipped", T`✕ Skipped`) : "");
    $("#tab-hint").textContent = sel ? TAB_HINTS[sel] : "";
    if (sel) $("#list").setAttribute("aria-labelledby", "tab-" + sel);
    // These two tabs are always sorted by deadline, so the sort menu would do nothing there.
    $("#f-sort").hidden = own;
    updateTabScroll(true);

    const items = sel === "saved" ? saved : sel === "skipped" ? skipped : all.filter(({ ev }) => ev.status === sel);
    if (!items.length) {
      // Skipping the last matching programme must not look like a filter problem.
      const hidden = everything.length - all.length;
      $("#list").innerHTML = hidden
        ? `<div class="empty">${T`You skipped every programme that matches these filters.<br/>Open "✕ Skipped" to restore one.`}</div>`
        : `<div class="empty">${T`No programmes match these filters.`}<br/><button type="button" class="link-btn" data-action="clear-filters">${T`Clear all filters`}</button></div>`;
      return;
    }
    $("#list").innerHTML = (sel === "saved" ? planHtml(saved) : "") + items.map(({ p, ev }) => card(p, ev, own)).join("");
  }

  /**
   * Phones: the tab bar scrolls sideways. Fade its right edge while more tabs are hidden there,
   * and (after a re-render) bring the selected tab into view.
   */
  function updateTabScroll(reveal) {
    const bar = $("#status-tabs");
    if (reveal) {
      const t = bar.querySelector('[aria-selected="true"]');
      if (t && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, t.offsetLeft - bar.offsetLeft - 24);
    }
    bar.classList.toggle("more-right", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4);
    bar.classList.toggle("more-left", bar.scrollLeft > 4);
  }

  function card(p, ev, showStatus) {
    const isSaved = state.saved.includes(p.id);
    const isSkipped = state.skipped.includes(p.id);
    const appFee = p.fees.application && !(p.fees.application.nonEUOnly && state.profile.citizenship === "eu") ? p.fees.application : null;
    const a = appFor(p);
    // Window text for the details view: "approx. 1 May 2027 – 15 Jul 2027".
    const winText = (w) => (w.opens ? `${w.opensApprox ? T`approx.` + " " : ""}${fmtDate(w.opens)} – ${fmtDate(w.deadline)}` : T`until ${fmtDate(w.deadline)}`);
    const otherWin = p.application.eu
      ? (a.isEu ? T`Non-EU applicants: ${winText(p.application)}.` : T`EU/EEA citizens: ${winText({ ...p.application, ...p.application.eu })}.`)
      : "";
    const left = daysUntil(a.deadline);
    // Application window: "1 Apr – 15 May 2027" plus where we are in it today.
    const toOpen = a.opens ? daysUntil(a.opens) : null;
    const soon = left >= 0 && left <= 45 && (toOpen === null || toOpen <= 0);
    const winStatus =
      left < 0 ? T`Closed` :
      toOpen !== null && toOpen > 0 ? T`Opens in ${days(toOpen)}` + (a.opensApprox ? " " + T`(approx.)` : "") :
      left === 0 ? (toOpen !== null ? T`Open now · closes today` : T`Closes today`) :
      toOpen !== null ? T`Open now · closes in ${days(left)}` :
      T`Closes in ${days(left)}`;
    const sameYear = a.opens && a.opens.slice(0, 4) === a.deadline.slice(0, 4);
    const opensTxt = a.opens
      ? (a.opensApprox ? "~" : "") + (sameYear ? parseDate(a.opens).toLocaleDateString(DATE_LOCALE, { day: "numeric", month: "short" }) : fmtDate(a.opens))
      : "";
    const fee = tuitionFor(p);
    const icons = { ok: "✓", warn: "!", fail: "✕", info: "i", pending: "…" };
    const lang = p.languageKey === "German/English" ? T`German & English` : tx(p.languageKey);
    const meta = [p.private ? T`Private` : "", p.institutionType === "applied" ? T`Applied sciences` : "", p.degree, lang, tx(p.intake), fee > 0 ? T`${fmtEuro(fee)} per semester` : T`No tuition`].filter(Boolean);
    // On the card, show only what still needs attention; everything else sits under "details".
    // Missing profile inputs are the same on every card, so they collapse into one short line.
    const todo = ev.checks.filter((c) => c.s === "fail" || c.s === "warn");
    const pending = ev.checks.filter((c) => c.s === "pending");
    if (pending.length) todo.push({ s: "pending", label: T`Add to your profile:`, detail: pending.map((c) => c.label).join(", ") });
    const details = (c) => `${c.full || c.detail}${c.more ? " " + c.more : ""}`;
    // One line that says where this programme stands, with how much is in the way.
    const fails = ev.checks.filter((c) => c.s === "fail").length, warns = ev.checks.filter((c) => c.s === "warn").length;
    const verdict = ev.status === "no" && fails ? T`Not eligible yet · ${fails} missing`
      : ev.status === "action" && warns ? T`Almost there · ${warns} open`
      : STATUS[ev.status].tab;

    return `
<article class="card">
  <div class="card-head">
    <div class="card-title">
      <div class="chip ${ev.status}"><b aria-hidden="true">${STATUS[ev.status].icon}</b>${esc(verdict)}</div>
      <div class="uni">${esc(p.university)} · ${esc(p.city)}</div>
      <h3>${esc(p.name)}</h3>
      <div class="meta-line">${meta.map(esc).join(" · ")}</div>
    </div>
    <div class="deadline${soon ? " soon" : ""}">
      <div class="decide">
        <button type="button" class="save-btn${ev.status === "eligible" ? " go" : ""}" data-id="${esc(p.id)}" aria-pressed="${isSaved}" aria-label="${isSaved ? T`Remove from my applications: ${esc(p.name)}` : T`Add to my applications: ${esc(p.name)}`}">${isSaved ? T`✓ Applying` : T`+ Apply`}</button>
        <button type="button" class="skip-btn" data-id="${esc(p.id)}" aria-pressed="${isSkipped}" aria-label="${isSkipped ? T`Restore: ${esc(p.name)}` : T`Skip: ${esc(p.name)}`}">${isSkipped ? T`↩ Restore` : T`✕ Skip`}</button>
      </div>
      <span>${a.opens ? T`Application` : T`Deadline`}${a.isEu ? " · " + T`EU/EEA` : ""}</span>
      <strong>${a.opens ? `${esc(opensTxt)} – ` : ""}${fmtDate(a.deadline)}</strong>
      <small>${esc(winStatus)}</small>
    </div>
  </div>
  ${isSaved ? `<label class="track ${stageOf(p.id)}"><span>${T`Application status`}</span>
    <select class="track-sel" data-id="${esc(p.id)}">${STAGES.map((k) => `<option value="${k}"${k === stageOf(p.id) ? " selected" : ""}>${esc(STAGE_LABELS[k])}</option>`).join("")}</select></label>
  ${((c) => c.total ? `<p class="docs-line${c.ready === c.total ? " done" : ""}">${T`Documents: ${c.ready} of ${c.total} ready`}${c.own ? " · " + (c.own === 1 ? T`1 more is specific to this programme` : T`${c.own} more are specific to this programme`) : ""}</p>` : "")(docCount(p))}` : ""}
  ${p.notice && p.notice.type === "warning" ? `<p class="notice"><strong>${T`Note:`}</strong> ${esc(p.notice.text)}</p>` : ""}
  ${todo.length
    ? `<div class="todo"><ul>${todo.map((c) => `<li class="${c.s}"><strong>${esc(c.label)}</strong>${esc(c.detail)}</li>`).join("")}</ul></div>`
    : `<p class="allset">${T`✓ You meet every requirement we can check.`}</p>`}

  <details class="more">
    <summary>${T`Details and how to apply`}</summary>
    <div class="more-body">
    <h4>${T`Your requirements check`}</h4>
    <ul class="checks">
      ${ev.checks.map((c) => `<li class="check ${c.s}"><span class="ic" aria-hidden="true">${icons[c.s]}</span><span><span class="lbl">${esc(c.label)}:</span> ${esc(details(c))}</span></li>`).join("")}
    </ul>
    ${p.notice && p.notice.type !== "warning" ? `<p class="notice">${esc(p.notice.text)}</p>` : ""}
    <div class="more-grid">
      <div>
        <h4>${T`How to apply`}</h4>
        <p>${sentence(a.route)}</p>
        ${a.note ? `<p>${sentence(a.note)}</p>` : ""}
        <p><strong>${T`Your window`}${a.isEu ? " " + T`(EU/EEA citizens)` : p.application.eu ? " " + T`(non-EU)` : ""}:</strong> ${winText(a)}</p>
        ${otherWin ? `<p class="muted">${esc(otherWin)}</p>` : ""}
        <h4 style="margin-top:14px">${T`Fees`}</h4>
        <p><strong>${T`Tuition:`}</strong> ${p.fees.tuitionAll
          ? T`${fmtEuro(p.fees.tuitionAll)} per semester for everyone, EU citizens included.`
          : state.profile.citizenship === "eu"
            ? T`none for EU/EEA citizens` + (p.fees.tuitionNonEU ? " " + T`(non-EU: ${fmtEuro(p.fees.tuitionNonEU)} per semester)` : "") + "."
            : p.fees.tuitionNonEU ? T`${fmtEuro(p.fees.tuitionNonEU)} per semester for non-EU students.` : T`none.`}</p>
        <p>${T`<strong>Semester contribution</strong> (everyone pays it):`} ${sentence(p.fees.semester)}</p>
        ${p.fees.tuitionNote ? `<p>${sentence(p.fees.tuitionNote)}</p>` : ""}
        ${appFee ? `<p><strong>${T`Application fee:`}</strong> ${appFee.nonEUOnly ? T`${fmtEuro(appFee.amount)} for non-EU applicants` : fmtEuro(appFee.amount)}.${appFee.note ? " " + esc(tx(appFee.note)) : ""}</p>` : ""}
        ${p.fees.other ? `<p>${sentence(p.fees.other)}</p>` : ""}
      </div>
      <div>
        <h4>${T`Documents`}</h4>
        <ul>${isSaved ? docLines(p).map((l) => `<li${l.ready ? ' class="doc-ready"' : ""}>${esc(l.text)}</li>`).join("") : p.documents.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>
      </div>
      <div>
        <h4>${T`Requirements in detail`}</h4>
        <p><strong>${T`Bachelor:`}</strong> ${esc(p.bachelorFields.note)}</p>
        ${p.ectsRules.length ? `<p><strong>${T`Subject ECTS:`}</strong> ${esc(describeRules(p.ectsRules))}</p>` : ""}
        <p><strong>${T`Selection:`}</strong> ${esc(p.grade.selection)}</p>
        <p><strong>${T`English:`}</strong> ${esc(p.english.note)}</p>
        ${p.extraLanguage ? `<p><strong>${T`Other languages:`}</strong> ${esc(p.extraLanguage)}</p>` : ""}
      </div>
    </div>
    ${p.caveats && p.caveats.length ? `<div class="caveats"><h4>${T`Check before applying`}</h4><ul>${p.caveats.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
    <div class="sources">
      ${T`Official sources:`} ${p.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(" · ")}
      · ${T`Last checked ${fmtDate(p.lastChecked)}`}
    </div>
    </div>
  </details>
</article>`;
  }

  /** One-line summaries shown on the collapsed profile sections. */
  function renderSummaries() {
    const p = state.profile;
    const fieldLabel = $('[data-key="field"]').selectedOptions[0]?.textContent || "";
    const set = (id, text, empty) => {
      const el = $("#sum-" + id);
      el.textContent = text || empty;
      el.classList.toggle("empty", !text);
    };
    const total = num(p.totalEcts);
    set("degree", [fieldLabel, total ? T`${total} ECTS` : "", p.finished === "yes" ? T`graduated` : T`studying`].filter(Boolean).join(" · "), "");
    const de = germanGrade(p);
    set("grade", de === null ? "" : de > 4 ? T`Below passing (4.0)` : `${truncGrade(de).toFixed(1)} ${p.gradeSource === "vpd" ? T`(from your VPD)` : T`(estimated)`}`, T`Not added yet`);
    const parts = [["business", T`Business`], ["economics", T`Econ`], ["math", T`Math`], ["statistics", T`Stats`], ["informatics", T`IT`]]
      .filter(([c]) => ectsOf(c) > 0).map(([c, l]) => `${l} ${ectsOf(c)}`);
    set("credits", parts.join(" · "), T`Not added yet`);
    const enLabel = { none: T`No English certificate`, ielts: "IELTS", toefl: "TOEFL", toeflBand: T`TOEFL band`, medium: T`English-taught bachelor` }[p.englishType];
    const en = ["ielts", "toefl", "toeflBand"].includes(p.englishType) && p.englishScore
      ? `${enLabel} ${p.englishScore}${englishScoreError() ? " " + T`(invalid)` : ""}` : enLabel;
    set("lang", [en, p.german === "none" ? T`no German` : T`German ${p.german}`, p.testType === "none" ? "" : p.testType].filter(Boolean).join(" · "), "");
  }

  function render() {
    syncFormVisibility();
    renderGradeOut();
    renderSummaries();
    if (initFilters.updateMore) initFilters.updateMore();
    renderList();
    save();
  }

  // ---------- wiring ----------
  function initProfile() {
    document.querySelectorAll("[data-key]").forEach((el) => {
      const key = el.dataset.key;
      el.value = state.profile[key] ?? "";
      el.addEventListener("input", () => {
        if (el.type === "number") {
          // Half-typed input like "6." or "-": wait for the next keystroke.
          if (el.value === "" && el.validity.badInput) return;
          const why = refuseReason(key, el.value);
          if (why) {
            el.value = state.profile[key] ?? "";
            flashErr(key, why);
            return;
          }
        }
        state.profile[key] = el.value;
        // A score only makes sense for the test it was entered for.
        const scoreKey = { englishType: "englishScore", testType: "testScore" }[key];
        if (scoreKey) {
          state.profile[scoreKey] = "";
          const s = document.querySelector(`[data-key="${scoreKey}"]`);
          if (s) s.value = "";
        }
        render();
      });
      // Show "too low" messages once the user leaves the field.
      if (el.type === "number") el.addEventListener("blur", syncFormVisibility);
    });
    const fillForm = () => document.querySelectorAll("[data-key]").forEach((el) => (el.value = state.profile[el.dataset.key] ?? ""));
    // Reset clears at once and offers Undo (no blocking confirm dialog). Apply/skip decisions are kept.
    let undoTimer = null;
    $("#reset-profile").addEventListener("click", () => {
      const before = { ...state.profile };
      state.profile = { ...DEFAULT_PROFILE };
      fillForm();
      render();
      document.querySelectorAll(".sec").forEach((d) => (d.open = true));
      $("#sample-note").hidden = true;
      const note = $("#reset-note");
      note.hidden = false;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(() => (note.hidden = true), 10000);
      $("#undo-reset").onclick = () => {
        state.profile = before;
        fillForm();
        render();
        note.hidden = true;
      };
    });
    // Sample profile (sample-profile.js): a made-up student in the profile, "My details" and the course
    // table at once, to try the site and the extension. Asks before replacing what is there; Undo puts it back.
    const SAMPLE = window.MC_SAMPLE;
    let sampleTimer = null;
    if (!SAMPLE) $("#load-sample").hidden = true;
    else $("#load-sample").addEventListener("click", () => {
      if (SAMPLE.hasData(DEFAULT_PROFILE) && !confirm(T`Replace your profile, "My details" and the course table of the application page with a made-up sample student? Your chosen programmes and your model key stay. You can undo it right after.`)) return;
      save();
      const before = SAMPLE.load();
      const oldProfile = state.profile;
      state.profile = { ...DEFAULT_PROFILE, ...SAMPLE.profile };
      fillForm();
      render();
      $("#reset-note").hidden = true;
      const note = $("#sample-note");
      note.hidden = false;
      clearTimeout(sampleTimer);
      sampleTimer = setTimeout(() => (note.hidden = true), 15000);
      $("#undo-sample").onclick = () => {
        SAMPLE.restore(before);
        state.profile = oldProfile;
        fillForm();
        render();
        note.hidden = true;
      };
    });
    // Each scale has its own usual minimum pass grade; prefill it when the scale changes.
    $('[data-key="gradeScale"]').addEventListener("input", () => {
      const min = { tr4: "2.00", 100: "50" }[state.profile.gradeScale];
      if (min) { state.profile.gradeMin = min; $('[data-key="gradeMin"]').value = min; }
      // A GPA means nothing on another scale (3.2 out of 4 is not 3.2 out of 100).
      state.profile.grade = "";
      $('[data-key="grade"]').value = "";
      render();
    });
  }

  function initFilters() {
    const f = state.filters;
    // Field: one select instead of many chips.
    const usedFields = Object.keys(FIELD_LABELS).filter((k) => PROGRAMS.some((p) => p.fields.includes(k)));
    $("#f-field").innerHTML = `<option value="">${T`All fields`}</option>` +
      usedFields.map((k) => `<option value="${k}">${esc(FIELD_LABELS[k])}</option>`).join("");
    $("#f-field").value = f.fields[0] || "";
    $("#f-field").addEventListener("input", () => { f.fields = $("#f-field").value ? [$("#f-field").value] : []; render(); });

    // Location: one select, grouped by city. Pick a whole city or one university in it.
    // Option value = "city|university" (university empty = whole city).
    const cities = [...new Set(PROGRAMS.map((p) => p.city))].sort();
    $("#f-location").innerHTML = `<option value="|">${T`All cities &amp; universities`}</option>` +
      cities.map((c) => {
        const unis = [...new Set(PROGRAMS.filter((p) => p.city === c).map((p) => p.university))].sort();
        const whole = unis.length > 1 ? `<option value="${esc(c)}|">${T`All of ${esc(c)}`}</option>` : "";
        return `<optgroup label="${esc(c)}">${whole}${unis.map((u) => `<option value="${esc(c)}|${esc(u)}">${esc(u)}</option>`).join("")}</optgroup>`;
      }).join("");
    const locValue = () => {
      // A single-university city has no "All of …" option, so map it to the university.
      const v = `${f.city}|${f.uni}`;
      if ([...$("#f-location").options].some((o) => o.value === v)) return v;
      const o = [...$("#f-location").options].find((x) => x.value.startsWith(f.city + "|") && f.city);
      return o ? o.value : "|";
    };
    $("#f-location").value = locValue();
    $("#f-location").addEventListener("input", () => {
      [f.city, f.uni] = $("#f-location").value.split("|");
      render();
    });

    // Only offer the school-type filter once the data has universities of applied sciences.
    if (!PROGRAMS.some((p) => p.institutionType === "applied")) {
      $("#f-inst").closest("label").hidden = true;
      f.inst = "";
    }

    // "More filters" panel and its active-count badge.
    const moreBtn = $("#f-more-btn");
    moreBtn.addEventListener("click", () => {
      const open = $("#f-more").hidden;
      $("#f-more").hidden = !open;
      moreBtn.setAttribute("aria-expanded", String(open));
    });
    initFilters.updateMore = () => {
      const n = [f.lang, f.tuition !== "" ? "t" : "", f.notest, f.nogerman, f.private, f.inst].filter(Boolean).length;
      moreBtn.textContent = n ? T`More filters (${n})` : T`More filters`;
      moreBtn.classList.toggle("active", n > 0);
    };
    $("#status-tabs").addEventListener("scroll", () => updateTabScroll(false), { passive: true });
    window.addEventListener("resize", () => updateTabScroll(false));
    const clearFilters = () => {
      Object.assign(f,{ search: "", city: "", uni: "", lang: "", tuition: "", fields: [], notest: false, nogerman: false, private: false, inst: "" });
      $("#f-search").value = ""; $("#f-field").value = ""; $("#f-location").value = "|";
      $("#f-lang").value = ""; $("#f-tuition").value = ""; $("#f-inst").value = "";
      $("#f-notest").checked = false; $("#f-nogerman").checked = false; $("#f-private").checked = false;
      render();
    };
    $("#f-clear").addEventListener("click", clearFilters);

    $("#list").addEventListener("click", (e) => {
      if (e.target.closest('[data-action="clear-filters"]')) { clearFilters(); return; }
      if (e.target.closest('[data-action="ics"]')) {
        downloadIcs(PROGRAMS.filter((p) => state.saved.includes(p.id)).map((p) => ({ p })));
        return;
      }
      const b = e.target.closest(".save-btn, .skip-btn");
      if (!b) return;
      const id = b.dataset.id;
      // One decision per programme: choosing "apply" clears "skip" and the other way round.
      const [mine, other] = b.classList.contains("save-btn") ? ["saved", "skipped"] : ["skipped", "saved"];
      const wasOn = state[mine].includes(id);
      state[mine] = wasOn ? state[mine].filter((x) => x !== id) : [...state[mine], id];
      if (!wasOn) state[other] = state[other].filter((x) => x !== id);
      if (!state.saved.includes(id)) delete state.progress[id];
      render();
      // Keep the keyboard focus on the same button; if the card left this tab, move to the tab bar.
      const again = document.querySelector(`.${b.classList.contains("save-btn") ? "save-btn" : "skip-btn"}[data-id="${CSS.escape(id)}"]`)
        || document.querySelector('.status-tab[aria-selected="true"]');
      if (again) again.focus();
    });

    $("#list").addEventListener("change", (e) => {
      const box = e.target.closest(".doc-check");
      if (box) {
        const k = box.dataset.kind;
        state.docs = box.checked ? [...state.docs.filter((x) => x !== k), k] : state.docs.filter((x) => x !== k);
        render();
        const same = document.querySelector(`.doc-check[data-kind="${k}"]`);
        if (same) same.focus();
        return;
      }
      const sel = e.target.closest(".track-sel");
      if (!sel) return;
      const id = sel.dataset.id;
      if (sel.value === "preparing") delete state.progress[id]; else state.progress[id] = sel.value;
      render();
      const again = document.querySelector(`.track-sel[data-id="${CSS.escape(id)}"]`);
      if (again) again.focus();
    });

    $("#status-tabs").addEventListener("click", (e) => {
      const b = e.target.closest(".status-tab");
      if (!b || b.disabled) return;
      f.status = b.dataset.status;
      render();
    });
    $("#status-tabs").addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const tabs = [...document.querySelectorAll(".status-tab:not([disabled])")];
      const i = tabs.findIndex((t) => t.dataset.status === renderList.shown);
      const next =
        e.key === "Home" ? tabs[0] :
        e.key === "End" ? tabs[tabs.length - 1] :
        tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      if (!next) return;
      f.status = next.dataset.status;
      render();
      const el = document.querySelector(`.status-tab[data-status="${f.status}"]`);
      if (el) el.focus();
    });

    const bind = (sel, key, prop = "value") => {
      const el = $(sel);
      el[prop] = f[key];
      el.addEventListener(prop === "checked" ? "change" : "input", () => { f[key] = el[prop]; render(); });
    };
    bind("#f-search", "search");
    bind("#f-lang", "lang");
    bind("#f-tuition", "tuition");
    bind("#f-sort", "sort");
    bind("#f-notest", "notest", "checked");
    bind("#f-nogerman", "nogerman", "checked");
    bind("#f-private", "private", "checked");
    bind("#f-inst", "inst");
  }

  /**
   * Translate the static page (index.html stays English): every text node, placeholder and
   * aria-label that the dictionary knows. Runs once, before anything reads the page.
   */
  function translatePage() {
    document.documentElement.lang = LANG;
    document.querySelectorAll("[data-lang]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.lang === LANG));
      b.addEventListener("click", () => { if (b.dataset.lang !== LANG) window.MC_setLang(b.dataset.lang); });
    });
    if (LANG === "en") return;
    const key = (text) => text.replace(/\s+/g, " ").trim();
    document.title = tx(document.title);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest("script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const k = key(n.nodeValue);
      if (k && DICT[k]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), DICT[k]);
    });
    document.querySelectorAll("[placeholder], [aria-label]").forEach((el) => {
      for (const attr of ["placeholder", "aria-label"]) {
        const v = el.getAttribute(attr);
        if (v && DICT[v]) el.setAttribute(attr, DICT[v]);
      }
    });
    // Programme texts (requirements, routes, documents) come from the official pages and stay English.
    $(".disclaimer").append(" " + T`Programme details come from the official university pages and are shown in English.`);
  }

  translatePage();
  renderMeta();
  initProfile();
  initFilters();
  render();
  // First visit: open the sections that still need input. Returning users see the compact summary.
  document.querySelectorAll(".sec").forEach((d) => {
    if ($("#sum-" + d.dataset.sec).classList.contains("empty") || !hasAnyEcts()) d.open = true;
  });
  if (state.filters.lang || state.filters.tuition !== "" || state.filters.notest || state.filters.nogerman || state.filters.private || state.filters.inst) {
    $("#f-more").hidden = false;
    $("#f-more-btn").setAttribute("aria-expanded", "true");
  }
})();
