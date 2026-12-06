#!/usr/bin/env node
/*
 * Checks the programme data in master-compass/data before the site is published.
 * Run: node scripts/check-data.js
 * Errors (broken data) make it exit with code 1; warnings (e.g. a deadline that has
 * passed) are only printed. See master-compass/data/SCHEMA.md for the format.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SITE = path.join(__dirname, "..", "master-compass");
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const FIELDS = ["management", "finance", "marketing", "accounting", "supply-chain", "economics", "analytics", "information-systems", "health", "sustainability", "entrepreneurship"];
const APPLICANT_FIELDS = ["business", "economics", "finance", "quantitative", "social", "other"];
const CATS = ["business", "economics", "math", "statistics", "informatics", "accounting", "engineering"];
const LANG_KEYS = ["English", "German/English", "German"];
const CEFR = ["none", "A1", "A2", "B1", "B2", "C1", "C2", "English proof"];
const TEST_STATUS = ["none", "optional", "required", "conditional"];
const MEDIUM = ["yes", "no", "conditional"];

const isStr = (v) => typeof v === "string" && v.trim() !== "";
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
function isDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
const todayStr = new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// ---------- 1. Load the data files in the same order as index.html ----------
const html = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
const listed = [...html.matchAll(/<script src="(data\/[^"]+\.js)"><\/script>/g)].map((m) => m[1]);
const onDisk = fs.readdirSync(path.join(SITE, "data")).filter((f) => f.endsWith(".js")).map((f) => "data/" + f);
for (const f of onDisk) if (!listed.includes(f)) err(f, "the file exists but index.html does not load it");
for (const f of listed) if (!onDisk.includes(f)) err(f, "index.html loads it but the file is missing");

const ctx = vm.createContext({});
ctx.window = ctx; // the data files write to window.PROGRAMS
for (const f of listed.filter((x) => onDisk.includes(x))) {
  try {
    vm.runInContext(fs.readFileSync(path.join(SITE, f), "utf8"), ctx, { filename: f });
  } catch (e) {
    err(f, `the file does not run: ${e.message}`);
  }
}
const programs = Array.isArray(ctx.PROGRAMS) ? ctx.PROGRAMS : [];
const meta = ctx.PROGRAMS_META || {};
if (!programs.length) err("data", "no programmes were loaded");
if (!isDate(meta.lastUpdated)) err("data/_meta.js", `lastUpdated "${meta.lastUpdated}" is not a valid YYYY-MM-DD date`);
if (!isStr(meta.cycle)) err("data/_meta.js", "cycle is missing");

// ---------- 2. Check each programme ----------
function checkCond(where, c) {
  if (!c || typeof c !== "object") return err(where, "a condition is not an object");
  if (c.grade !== undefined) {
    if (!isNum(c.grade) || c.grade < 1 || c.grade > 4) err(where, `grade condition ${c.grade} must be between 1.0 and 4.0`);
    return;
  }
  if (!Array.isArray(c.cats) || !c.cats.length) return err(where, "a condition has no cats");
  for (const cat of c.cats) if (!CATS.includes(cat)) err(where, `unknown ECTS category "${cat}"`);
  if (c.cats.includes("accounting") && c.cats.includes("business")) err(where, "accounting is part of business; never sum the two");
  if (c.min === undefined && c.minPctOfTotal === undefined) err(where, "a condition needs min or minPctOfTotal");
  if (c.min !== undefined && (!isNum(c.min) || c.min <= 0)) err(where, `min ${c.min} must be a positive number`);
  if (c.minPctOfTotal !== undefined && (!isNum(c.minPctOfTotal) || c.minPctOfTotal <= 0 || c.minPctOfTotal > 100)) err(where, `minPctOfTotal ${c.minPctOfTotal} must be 1–100`);
  if (!isStr(c.label)) err(where, "a condition has no label");
}

function checkWindow(where, w, isEu) {
  if (w.deadline !== undefined && !isDate(w.deadline)) err(where, `deadline "${w.deadline}" is not a valid date`);
  if (!isEu && w.deadline === undefined) err(where, "application.deadline is missing");
  if (w.opens != null && !isDate(w.opens)) err(where, `opens "${w.opens}" is not a valid date`);
  if (isDate(w.opens) && isDate(w.deadline) && w.opens > w.deadline) err(where, `opens (${w.opens}) is after the deadline (${w.deadline})`);
  if (isDate(w.deadline) && w.deadline < todayStr) warn(where, `the deadline ${w.deadline} has passed; update it for the next intake`);
}

const ids = new Set();
const limits = new Map(); // application.limit group -> first definition seen
for (const p of programs) {
  const id = isStr(p && p.id) ? p.id : "(programme without id)";
  if (!isStr(p && p.id)) { err(id, "id is missing"); continue; }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) err(id, "id must be lowercase kebab-case");
  if (ids.has(p.id)) err(id, "the same id is used twice");
  ids.add(p.id);

  for (const k of ["university", "city", "state", "name", "degree", "language", "intake"]) if (!isStr(p[k])) err(id, `${k} is missing`);
  if (!LANG_KEYS.includes(p.languageKey)) err(id, `languageKey "${p.languageKey}" must be one of ${LANG_KEYS.join(", ")}`);
  if (p.institutionType !== undefined && !["university", "applied"].includes(p.institutionType)) err(id, `institutionType "${p.institutionType}" is unknown`);
  if (p.private !== undefined && typeof p.private !== "boolean") err(id, "private must be true or false");
  if (!Array.isArray(p.fields) || !p.fields.length) err(id, "fields is empty");
  else for (const f of p.fields) if (!FIELDS.includes(f)) err(id, `unknown field "${f}"`);
  if (!isNum(p.ects) || p.ects <= 0) err(id, "ects must be a positive number");
  if (!isNum(p.semesters) || p.semesters <= 0) err(id, "semesters must be a positive number");
  if (p.notice !== undefined && (!["warning", "info"].includes(p.notice && p.notice.type) || !isStr(p.notice.text))) err(id, "notice needs type (warning/info) and text");

  const bf = p.bachelorFields;
  if (!bf || !Array.isArray(bf.standard)) err(id, "bachelorFields.standard is missing");
  else for (const f of bf.standard) if (!APPLICANT_FIELDS.includes(f)) err(id, `unknown bachelor field "${f}"`);

  if (!Array.isArray(p.ectsRules)) err(id, "ectsRules must be a list ([] if none)");
  else p.ectsRules.forEach((alt, i) => {
    if (!Array.isArray(alt) || !alt.length) return err(id, `ectsRules alternative ${i + 1} must be a non-empty list`);
    alt.forEach((c) => checkCond(`${id} (ectsRules)`, c));
  });
  if (p.bonusRules !== undefined) {
    if (!Array.isArray(p.bonusRules)) err(id, "bonusRules must be a list");
    else p.bonusRules.forEach((b) => {
      if (!isStr(b.label) || !isNum(b.points) || !Array.isArray(b.conds)) return err(id, "each bonus rule needs label, points and conds");
      b.conds.forEach((c) => checkCond(`${id} (bonusRules)`, c));
    });
  }
  for (const k of ["partialMinPct", "partialMinEcts"]) if (p[k] !== undefined && (!isNum(p[k]) || p[k] <= 0)) err(id, `${k} must be a positive number`);
  if (isNum(p.partialMinPct) && p.partialMinPct > 100) err(id, "partialMinPct can't be over 100");

  const g = p.grade;
  if (!g || typeof g !== "object") err(id, "grade is missing");
  else {
    if (g.min !== null && (!isNum(g.min) || g.min < 1 || g.min > 4)) err(id, `grade.min ${g.min} must be null or between 1.0 and 4.0`);
    if (!isStr(g.selection)) err(id, "grade.selection is missing");
    if (g.historicalCutoff !== undefined && (!isNum(g.historicalCutoff) || g.historicalCutoff < 1 || g.historicalCutoff > 4)) err(id, "grade.historicalCutoff must be between 1.0 and 4.0");
  }

  const t = p.test;
  if (!t || !TEST_STATUS.includes(t.status)) err(id, `test.status must be one of ${TEST_STATUS.join(", ")}`);
  else if (!Array.isArray(t.accepted)) err(id, "test.accepted must be a list");
  else if ((t.status === "optional" || t.status === "required") && !t.accepted.length) err(id, "test.accepted is empty although a test is optional or required");

  const en = p.english;
  if (!en || !CEFR.includes(en.cefr)) err(id, `english.cefr must be one of ${CEFR.join(", ")}`);
  else {
    if (en.ielts != null && (!isNum(en.ielts) || en.ielts < 0 || en.ielts > 9 || !Number.isInteger(en.ielts * 2))) err(id, `english.ielts ${en.ielts} must be 0–9 in steps of 0.5`);
    if (en.toefl != null && (!isNum(en.toefl) || en.toefl < 0 || en.toefl > 120 || !Number.isInteger(en.toefl))) err(id, `english.toefl ${en.toefl} must be a whole number 0–120`);
    if (en.cefr !== "none" && !MEDIUM.includes(en.englishMedium)) err(id, `english.englishMedium must be one of ${MEDIUM.join(", ")}`);
  }
  if (p.german !== null && p.german !== undefined && !CEFR.includes(p.german.cefr)) err(id, `german.cefr "${p.german && p.german.cefr}" is unknown`);

  const a = p.application;
  if (!a || typeof a !== "object") err(id, "application is missing");
  else {
    if (typeof a.vpd !== "boolean") err(id, "application.vpd must be true or false");
    if (!isStr(a.route)) err(id, "application.route is missing");
    checkWindow(id, a, false);
    if (a.eu != null) checkWindow(`${id} (EU window)`, a.eu, true);
    if (a.uniAssist !== undefined && !["apply", "free", "unclear"].includes(a.uniAssist)) err(id, `application.uniAssist "${a.uniAssist}" must be apply, free or unclear`);
    if (a.uniAssist !== undefined && a.vpd === true) err(id, "application.uniAssist must be left out when vpd is true (a VPD already means uni-assist)");
    if (a.limit !== undefined) {
      const l = a.limit;
      if (!l || !isStr(l.group) || !isStr(l.label) || !Number.isInteger(l.max) || l.max < 1) err(id, "application.limit needs group, label and a whole number max of 1 or more");
      else {
        const seen = limits.get(l.group);
        if (seen && (seen.max !== l.max || seen.label !== l.label)) err(id, `application.limit group "${l.group}" has two different max or label values`);
        limits.set(l.group, l);
      }
    }
  }

  const fe = p.fees;
  if (!fe || typeof fe !== "object") err(id, "fees is missing");
  else {
    if (!isNum(fe.tuitionNonEU) || fe.tuitionNonEU < 0) err(id, "fees.tuitionNonEU must be 0 or more");
    if (fe.tuitionAll !== undefined && (!isNum(fe.tuitionAll) || fe.tuitionAll < 0)) err(id, "fees.tuitionAll must be 0 or more");
    if (!isStr(fe.semester)) err(id, "fees.semester is missing");
    if (fe.application !== undefined) {
      const f = fe.application;
      if (!f || !isNum(f.amount) || f.amount <= 0) err(id, "fees.application.amount must be more than 0");
      else if (f.nonEUOnly !== undefined && typeof f.nonEUOnly !== "boolean") err(id, "fees.application.nonEUOnly must be true or false");
      else if (f.note !== undefined && !isStr(f.note)) err(id, "fees.application.note must be a text");
    }
  }

  if (!Array.isArray(p.sources) || !p.sources.length) err(id, "sources is empty (at least one official page)");
  else for (const s of p.sources) {
    if (!s || !isStr(s.label)) err(id, "a source has no label");
    if (!s || !/^https?:\/\/[^\s]+$/.test(s.url || "")) err(id, `source URL "${s && s.url}" is not a valid link`);
  }
  if (!isDate(p.lastChecked)) err(id, `lastChecked "${p.lastChecked}" is not a valid date`);
  else if (p.lastChecked > todayStr) warn(id, `lastChecked ${p.lastChecked} is in the future`);
  else if (daysBetween(p.lastChecked, todayStr) > 365) warn(id, `last checked ${p.lastChecked}, over a year ago`);
  if (p.caveats !== undefined && (!Array.isArray(p.caveats) || !p.caveats.every(isStr))) err(id, "caveats must be a list of texts");

  // Text that leaked from code into what users read.
  const text = JSON.stringify(p);
  if (/\b(undefined|NaN)\b/.test(text)) err(id, 'the text contains "undefined" or "NaN"');
}

// ---------- 3. Translations: every interface text must exist in every dictionary ----------
// English is the source. Keys come from three places: T`…` templates in app.js (each ${…}
// becomes {0}, {1}, …), the labels of add("…", "Label", …) calls, and the text, placeholders
// and aria-labels of index.html. Dictionaries: master-compass/i18n/<lang>.js.
/** Reads the template literal that starts at src[i] (a backtick). Returns its key, the ${…} sources and the end index. */
function readTemplate(src, i) {
  let key = "", n = 0;
  const exprs = [];
  for (i++; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\\") { key += src[i + 1]; i++; continue; }
    if (ch === "`") return { key, exprs, end: i };
    if (ch !== "$" || src[i + 1] !== "{") { key += ch; continue; }
    const start = i + 2;
    let depth = 1;
    for (i = start; i < src.length && depth; i++) {
      const c = src[i];
      if (c === "`") i = readTemplate(src, i).end;
      else if (c === '"' || c === "'") { for (i++; src[i] !== c; i++) if (src[i] === "\\") i++; }
      else if (c === "{") depth++;
      else if (c === "}") depth--;
    }
    i--; // now on the closing brace
    exprs.push(src.slice(start, i));
    key += `{${n++}}`;
  }
  throw new Error("unterminated template literal");
}
function templateKeys(src, keys) {
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== "`") continue;
    const t = readTemplate(src, i);
    if (src[i - 1] === "T" && !/[\w$.]/.test(src[i - 2] || " ")) keys.add(t.key);
    t.exprs.forEach((e) => templateKeys(e, keys));
    i = t.end;
  }
}
const uiKeys = new Set();
try {
  const appSrc = fs.readFileSync(path.join(SITE, "app.js"), "utf8");
  templateKeys(appSrc, uiKeys);
  // apply.html has no text of its own: apply.js renders the whole page through T.
  templateKeys(fs.readFileSync(path.join(SITE, "apply.js"), "utf8"), uiKeys);
  for (const m of appSrc.matchAll(/\badd\("\w+", "([^"]+)"/g)) uiKeys.add(m[1]);
  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/^[\s\S]*<body>/, "");
  const unescape = (t) => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  for (const part of body.split(/<[^>]+>/)) {
    const t = unescape(part.replace(/\s+/g, " ").trim());
    if (/[a-z]{2}/.test(t)) uiKeys.add(t); // skips "GMAT", "A1", "EN": names and codes stay as they are
  }
  for (const m of body.matchAll(/\b(?:placeholder|aria-label)="([^"]+)"/g)) if (/[a-z]{2}/.test(m[1])) uiKeys.add(unescape(m[1]));
  uiKeys.add((html.match(/<title>([^<]+)<\/title>/) || [])[1]);

  const dictDir = path.join(SITE, "i18n");
  for (const f of fs.existsSync(dictDir) ? fs.readdirSync(dictDir).filter((x) => x.endsWith(".js")) : []) {
    const box = vm.createContext({});
    box.window = box;
    vm.runInContext(fs.readFileSync(path.join(dictDir, f), "utf8"), box, { filename: f });
    const lang = f.replace(/\.js$/, "");
    const dict = (box.MC_I18N || {})[lang];
    if (!dict) { err(`i18n/${f}`, `does not set window.MC_I18N.${lang}`); continue; }
    if (!html.includes(`<script src="i18n/${f}"></script>`)) err(`i18n/${f}`, "the file exists but index.html does not load it");
    const slots = (t) => [...new Set(String(t).match(/\{\d+\}/g) || [])].sort().join("");
    for (const k of uiKeys) {
      if (!isStr(dict[k])) err(`i18n/${f}`, `no translation for "${k}"`);
      else if ([...(dict[k].match(/\{\d+\}/g) || [])].some((s) => !k.includes(s))) err(`i18n/${f}`, `the translation of "${k}" uses a placeholder the English text does not have`);
      else if (slots(dict[k]) !== slots(k)) warn(`i18n/${f}`, `the translation of "${k}" drops a placeholder`);
    }
  }

  // The extension's panel has its own small dictionary (extension/panel-tr.js): same rule.
  const extKeys = new Set();
  templateKeys(fs.readFileSync(path.join(SITE, "extension", "panel.js"), "utf8"), extKeys);
  const extBox = vm.createContext({});
  extBox.window = extBox;
  vm.runInContext(fs.readFileSync(path.join(SITE, "extension", "panel-tr.js"), "utf8"), extBox, { filename: "panel-tr.js" });
  const extDict = extBox.MC_EXT_TR || {};
  for (const k of extKeys) {
    if (!isStr(extDict[k])) err("extension/panel-tr.js", `no translation for "${k}"`);
    else if ((k.match(/\{\d+\}/g) || []).sort().join("") !== (extDict[k].match(/\{\d+\}/g) || []).sort().join("")) err("extension/panel-tr.js", `the translation of "${k}" has other placeholders than the English text`);
  }
  for (const k of Object.keys(extDict)) if (!extKeys.has(k)) warn("extension/panel-tr.js", `"${k}" is not used by panel.js`);
} catch (e) {
  err("i18n", `the translation check failed: ${e.message}`);
}

// ---------- 4. Optional: write every source link for the link check ----------
// `node scripts/check-data.js --links links.md` lists the finished URLs (the data files build
// some of them from a shared base, so scanning the raw files would test half URLs).
const linksAt = process.argv.indexOf("--links");
if (linksAt > -1 && process.argv[linksAt + 1]) {
  const byUrl = new Map();
  for (const p of programs) for (const s of (p && Array.isArray(p.sources) ? p.sources : [])) {
    if (!s || !/^https?:\/\//.test(s.url || "")) continue;
    if (!byUrl.has(s.url)) byUrl.set(s.url, []);
    byUrl.get(s.url).push(p.id);
  }
  const out = [...byUrl].map(([url, ids]) => `- <${url}> used by ${ids.slice(0, 3).join(", ")}${ids.length > 3 ? ` and ${ids.length - 3} more` : ""}`);
  fs.writeFileSync(process.argv[linksAt + 1], out.join("\n") + "\n");
  console.log(`Wrote ${byUrl.size} unique links to ${process.argv[linksAt + 1]}.`);
}

// ---------- 5. Report ----------
const lines = [];
lines.push(`Checked ${programs.length} programmes from ${listed.length - 1} data files.`);
lines.push(errors.length ? `\n${errors.length} error(s):` : "\nNo errors.");
for (const e of errors) lines.push(`  ✗ ${e}`);
lines.push(warnings.length ? `\n${warnings.length} warning(s):` : "\nNo warnings.");
for (const w of warnings) lines.push(`  ! ${w}`);
console.log(lines.join("\n"));

if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    `### Data check: ${errors.length ? `❌ ${errors.length} error(s)` : "✅ no errors"}, ${warnings.length} warning(s)`,
    `${programs.length} programmes from ${listed.length - 1} data files.`,
    ...(errors.length ? ["", "**Errors** (the site is not published until these are fixed):", ...errors.map((e) => `- ${e}`)] : []),
    ...(warnings.length ? ["", "**Warnings:**", ...warnings.map((w) => `- ${w}`)] : []),
  ].join("\n");
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
}
process.exit(errors.length ? 1 : 0);
