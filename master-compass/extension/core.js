/* Runs inside the page the applicant is looking at (injected by the panel, isolated world).
 *
 * scan()  lists the form fields: label, kind, options, filled or empty. Never their values.
 * fill()  writes saved details into fields and reports what happened; a dry run also says what each
 *         field holds now, so the panel can show where the page differs from the saved details.
 * next()  finds the one button that only leads to the next page and, when asked, presses it.
 *
 * It never touches password fields, checkboxes, file inputs, hidden, disabled or read-only fields.
 * It never presses a button that submits, pays, confirms or deletes.
 */
(function () {
  "use strict";
  if (window.__mcFill) return;

  const fields = new Map(); // id -> { kind, el | els }
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  /** Lower case, no accents, no punctuation: "Türkiye" -> "turkiye", "Straße" -> "strasse". */
  const norm = (s) => String(s || "").toLowerCase().replace(/ı/g, "i").replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  /** Every element under root, through open shadow roots too. */
  function deepAll(root, selector, out) {
    out = out || [];
    root.querySelectorAll(selector).forEach((el) => out.push(el));
    root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) deepAll(el.shadowRoot, selector, out); });
    return out;
  }
  /** Something a person can see: it has a size, it is not transparent and it is not parked outside the page. */
  function visible(el) {
    if (!el.getClientRects().length) return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || +s.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right + window.scrollX > 0 && r.bottom + window.scrollY > 0;
  }
  /** May this field be written to right now? The same test when listing and when filling. */
  // A restyled radio button is often invisible itself; then its label is what the person sees.
  const writable = (el) => el.isConnected && !el.disabled && !el.readOnly && (visible(el) || (el.type === "radio" && [...(el.labels || [])].some(visible)));
  const textOf = (el) => clean(el && (el.innerText || el.textContent)).slice(0, 160);

  function labelOf(el) {
    const root = el.getRootNode();
    if (el.type === "radio" && !el.getAttribute("aria-label") && !el.closest("label") && !(el.id && root.querySelector && root.querySelector(`label[for="${CSS.escape(el.id)}"]`))) {
      // "( ) männlich ( ) weiblich" in one cell: the choice is the text right after the button.
      let n = el.nextSibling;
      while (n && n.nodeType === 3 && !clean(n.textContent)) n = n.nextSibling;
      if (n && n.nodeType === 3) return clean(n.textContent).slice(0, 80);
    }
    const aria = el.getAttribute("aria-label");
    if (aria) return clean(aria);
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const t = clean(by.split(/\s+/).map((id) => textOf(root.getElementById && root.getElementById(id))).join(" "));
      if (t) return t;
    }
    if (el.id && root.querySelector) {
      const l = root.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l && textOf(l)) return textOf(l);
    }
    const wrap = el.closest("label");
    if (wrap && textOf(wrap)) return textOf(wrap);
    // A table or grid layout: the text just before the field.
    const cell = el.closest("td, th, dd");
    const before = cell && cell.previousElementSibling;
    if (before && textOf(before)) return textOf(before);
    let prev = el.previousElementSibling;
    while (prev && !textOf(prev)) prev = prev.previousElementSibling;
    if (prev && !prev.matches("input, select, textarea, button") && textOf(prev).length < 80) return textOf(prev);
    return clean(el.getAttribute("title") || "");
  }
  const groupOf = (el) => { const f = el.closest("fieldset"); const l = f && f.querySelector("legend"); return l ? textOf(l) : ""; };

  // ---------- simple rules: which saved detail a field wants, judged by its label and attributes ----------
  const AUTOCOMPLETE = { "given-name": "givenName", "family-name": "familyName", email: "email", tel: "phone", "street-address": "street", "address-line1": "street", "postal-code": "postalCode", "address-level2": "city", country: "country", "country-name": "country", bday: "birthDate", sex: "gender" };
  // The first rule that matches wins, so the narrow ones come first.
  const RULES = [
    ["", /matrikel|student (id|number|no\b)|immatrikulation/], // not saved; and "Matrikelnummer an der Hochschule" is not the university
    ["givenName", /first name|given name|vorname|forename/], // before the passport rules: "given names as in the passport"
    ["familyName", /last name|family name|surname|nachname|familienname/],
    ["passportExpiry", /(passport|reisepass|\bpass\b).*(expir|valid|gultig|ablauf)/],
    ["passportNo", /(passport|reisepass|\bpass)\w* ?(number|no\b|nr\b|nummer)|(number|nummer|\bnr|\bno) (of |des |vom )?(the |your |ihres )?(passport|reisepass|pass\b)/],
    ["birthCountry", /country of birth|geburtsland|birth country/],
    ["birthPlace", /place of birth|geburtsort|birth ?place|city of birth/],
    ["birthDate", /date of birth|birth ?date|geburtsdatum|birthday|geburtstag|\bdob\b/],
    ["nationality", /nationalit|citizenship|staatsangehorigkeit|staatsburgerschaft/],
    ["gender", /gender|\bsex\b|geschlecht/],
    ["email", /e ?mail/],
    ["phone", /phone|telefon|mobil|handy/],
    ["postalCode", /postal|post ?code|\bzip\b|\bplz\b|postleitzahl/],
    ["street", /street|strasse|address line|anschrift|hausnummer/],
    ["city", /\bcity\b|\btown\b|\bstadt\b|wohnort|\bort\b/],
    ["country", /\bcountry\b|\bland\b/],
    ["ects", /\bects\b|credit points|leistungspunkte/],
    ["gpa", /durchschnittsnote|average grade|\bgpa\b|abschlussnote/],
    ["motherTongue", /muttersprache|mother tongue|native language/],
    // The earlier degree. A portal also asks which university and programme you apply TO, so inContext()
    // keeps these five only under a heading that speaks of the studies already done.
    ["degreeTitle", /bezeichnung des abschlusses|abschlussbezeichnung|art des abschlusses|akademischer grad|degree (title|awarded|obtained|name)|title of (the |your )?degree|name of (the |your )?degree/],
    ["studyStart", /studienbeginn|beginn des studiums|start of (your )?stud|studies (started|began)|date of enrol/],
    ["studyEnd", /studienende|ende des studiums|end of (your )?stud|abschlussdatum|datum des abschlusses|graduation date|date of graduation/],
    ["degreeProgramme", /studiengang|studienfach|degree program|study program|course of study|field of study|\bmajor\b/],
    ["uniName", /\bhochschule\b|\buniversit(y|at)\b|name of (the |your )?institution/],
    ["englishScore", /(toefl|ielts|englisch\w*|english).*(score|ergebnis|punktzahl|result)/],
    ["englishTest", /englisch\w* ?(nachweis|test|zertifikat)|nachweis.*englisch|english (language )?(test|certificate|proficiency)|proof of english/],
    ["germanTest", /deutsch\w* ?(nachweis|zertifikat)|nachweis.*deutsch|german (language )?(certificate|proficiency)|proof of german/],
  ];
  function guess(f) {
    const ac = (f.autocomplete || "").split(/\s+/).pop();
    if (AUTOCOMPLETE[ac]) return AUTOCOMPLETE[ac];
    for (const text of [norm(f.label), norm(f.name + " " + f.placeholder)]) {
      if (!text) continue;
      for (const [key, re] of RULES) if (re.test(text)) return key;
    }
    return "";
  }
  // The same word means something else under another heading: "Ort" under "Geburt" is the place of birth,
  // "Vorname des Vaters" is not the applicant, and the town of a school is not the home town.
  const OTHER_PERSON = /\b(vaters?|mutter|eltern|elternteils?|fathers?|mothers?|parents?|ehepartners?|ehepartnerin|spouse|notfall\w*|emergency|kontaktperson|baba|anne)\b/;
  const PLACE_OF_STUDY = /hochschul|schule|school|universit|abitur|abschluss|degree|institution|arbeitgeber|employer/;
  const EARLIER_STUDY = /^(uniName|degreeProgramme|degreeTitle|studyStart|studyEnd)$/;
  const DONE = /vorbildung|bisherig|hochschulabschluss|erststudium|abgeschlossen|studienverlauf|heimathochschule|bachelor|undergraduate|first degree|previous|prior|completed|home universit|education|lisans/;
  const WANTED = /bewerb|gewunscht|wunsch|angestrebt|zielstudiengang|apply|application for|desired|intended|choice/;
  function inContext(key, f) {
    if (!key) return key;
    const around = norm(f.group), all = norm(f.group + " " + f.label);
    if (OTHER_PERSON.test(all)) return "";
    if (EARLIER_STUDY.test(key)) return DONE.test(all) && !WANTED.test(all) ? key : ""; // otherwise left to the model
    if (/geburt|birth/.test(around)) return key === "city" ? "birthPlace" : key === "country" ? "birthCountry" : key;
    if (PLACE_OF_STUDY.test(around) && /^(city|country|street|postalCode)$/.test(key)) return ""; // left to the model
    return key;
  }

  /** Day, month or year when a date is split over several fields. */
  function partOf(f) {
    const t = norm(f.label + " " + f.name + " " + f.placeholder);
    const hits = [["day", /\b(day|tag|dd|tt)\b/], ["month", /\b(month|monat|mm)\b/], ["year", /\b(year|jahr|yyyy|jjjj|yy|jj)\b/]].filter(([, re]) => re.test(t));
    return hits.length === 1 ? hits[0][0] : ""; // "TT.MM.JJJJ" names all three: that is one whole date
  }

  function scan() {
    fields.clear();
    const out = [], uploads = [], radios = new Map();
    let n = 0;
    for (const el of deepAll(document, "input, select, textarea")) {
      const type = (el.getAttribute("type") || (el.tagName === "INPUT" ? "text" : el.tagName.toLowerCase())).toLowerCase();
      if (/^(hidden|password|submit|button|reset|image|checkbox|range|color|search)$/.test(type)) continue;
      if (type === "file") { if (!el.disabled) uploads.push(labelOf(el) || clean(el.name)); continue; }
      if (!writable(el)) continue;
      if (type === "radio") {
        const key = el.name || "radio-" + n;
        if (!radios.has(key)) radios.set(key, []);
        radios.get(key).push(el);
        continue;
      }
      const id = "f" + ++n;
      const kind = el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : type === "date" || type === "month" ? type : "text";
      const f = {
        id, kind, label: labelOf(el), group: groupOf(el), name: clean(el.name || el.id), placeholder: clean(el.placeholder),
        autocomplete: clean(el.getAttribute("autocomplete")),
        options: kind === "select" ? [...el.options].map((o) => clean(o.text)).filter(Boolean).slice(0, 40) : [],
        filled: kind === "select" ? el.selectedIndex > 0 && !!el.value : !!el.value.trim(),
      };
      f.guess = inContext(guess(f), f); f.part = partOf(f);
      // "Geburtsdatum" on a fieldset with Tag / Monat / Jahr inside: the group names the detail.
      if (!f.guess && f.part && f.group) f.guess = guess({ label: f.group, name: "", placeholder: "" });
      fields.set(id, { kind, el });
      out.push(f);
    }
    // "Ergebnis" and "Datum" right after the English test, under the same heading, are that test's.
    out.forEach((f, i) => {
      const before = out[i - 1];
      if (f.guess || !before || !/^english(Test|Score)$/.test(before.guess) || before.group !== f.group) return;
      const t = norm(f.label);
      if (before.guess === "englishTest" && /^(gesamt)?(ergebnis|score|punktzahl|result|overall)/.test(t)) f.guess = "englishScore";
      else if (/datum|\bdate\b/.test(t)) f.guess = "englishDate";
    });
    for (const [name, els] of radios) {
      const id = "f" + ++n;
      const f = {
        id, kind: "radio", label: groupOf(els[0]) || clean(els[0].getAttribute("aria-label")) || textOf((els[0].closest("td, dd") || {}).previousElementSibling) || name, group: "", name, placeholder: "", autocomplete: "",
        options: els.map((el) => labelOf(el) || clean(el.value)), filled: els.some((el) => el.checked), part: "",
      };
      f.guess = inContext(guess(f), f);
      fields.set(id, { kind: "radio", els });
      out.push(f);
    }
    const buttons = deepAll(document, "button, input[type=submit], input[type=button], a[role=button]").filter(visible)
      .map((b) => clean(b.innerText || b.value || b.getAttribute("aria-label"))).filter(Boolean).slice(0, 20);
    return {
      title: clean(document.title), host: location.host, path: location.pathname, // no query string: it can carry personal data
      headings: deepAll(document, "h1, h2, h3").filter(visible).map(textOf).filter(Boolean).slice(0, 10),
      buttons, uploads, fields: out,
    };
  }

  // ---------- writing a value ----------
  const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MONTHS = ["january januar ocak jan", "february februar subat feb", "march marz mart mar", "april nisan apr", "may mai mayis", "june juni haziran jun", "july juli temmuz jul", "august agustos aug", "september eylul sep sept", "october oktober ekim oct okt", "november kasim nov", "december dezember aralik dec dez"].map((s) => s.split(" "));
  // Different words for the same choice. Values are compared after norm().
  const SAME = [
    ["turkey", "turkiye", "turkei", "turkish", "turkisch", "turk", "tr", "tur", "t c", "republic of turkey", "republic of turkiye"],
    ["germany", "deutschland", "almanya", "german", "deutsch", "de", "deu"],
    ["male", "mannlich", "erkek", "man", "mann", "herr", "m", "mr"],
    ["female", "weiblich", "kadin", "woman", "frau", "f", "w", "ms", "mrs"],
    ["diverse", "divers", "other", "non binary", "d", "x"],
    ["english", "englisch", "ingilizce"],
  ];
  /** The index of the option that means `value`, or -1. */
  function pickOption(options, value) {
    const want = norm(value);
    if (!want) return -1;
    const opts = options.map(norm);
    let i = opts.indexOf(want);
    if (i >= 0) return i;
    const group = SAME.find((g) => g.includes(want));
    if (group) { i = opts.findIndex((o) => group.includes(o)); if (i >= 0) return i; }
    if (group) { i = opts.findIndex((o) => o.split(" ").some((w) => w.length > 2 && group.includes(w))); if (i >= 0) return i; }
    const hits = opts.map((o, k) => (o && (o.startsWith(want) || (want.length > 3 && o.includes(want))) ? k : -1)).filter((k) => k >= 0);
    return hits.length === 1 ? hits[0] : -1;
  }
  /** A saved date (2001-05-31) the way this field wants it. */
  function dateText(iso, f, el) {
    const m = ISO.exec(iso);
    if (!m) return iso;
    const [, y, mo, d] = m;
    if (f.kind === "date") return iso;
    if (f.kind === "month") return `${y}-${mo}`;
    const hint = (el.placeholder + " " + (el.getAttribute("pattern") || "") + " " + labelOf(el)).toLowerCase();
    // "TT.MM.JJJJ", "YYYY/MM/DD", "DD-MM-YYYY", "MM/JJJJ": the order and the separator the field names.
    const m2 = /\b(dd|tt|mm|yyyy|jjjj)\s*([./-])\s*(dd|tt|mm|yyyy|jjjj)(?:\s*\2\s*(dd|tt|mm|yyyy|jjjj))?\b/.exec(hint);
    if (m2) {
      const one = (t) => (/dd|tt/.test(t) ? d : t === "mm" ? mo : y);
      const tokens = [m2[1], m2[3], m2[4]].filter(Boolean);
      if (new Set(tokens.map(one)).size === tokens.length) return tokens.map(one).join(m2[2]);
    }
    return `${d}.${mo}.${y}`; // the German way
  }
  function setValue(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); // the native setter, so React and Vue notice
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }
  const mark = (el) => { el.style.outline = "2px solid #1f8f4d"; el.style.outlineOffset = "1px"; };

  /**
   * items: [{ id, value, part }]. value is the saved detail (dates as 2001-05-31).
   * dry = true only says what would be written. Returns [{ id, ok, text, why }].
   */
  function fill(items, dry) {
    return items.map(({ id, value, part, over }) => {
      const f = fields.get(id);
      if (!f) return { id, ok: false, why: "gone" };
      // The page may have changed since it was listed: a field that is gone, locked or hidden now is left alone.
      if (!(f.kind === "radio" ? f.els.every(writable) : writable(f.el))) return { id, ok: false, why: "gone" };
      value = String(value == null ? "" : value);
      const date = ISO.exec(value);
      if (f.kind === "radio") {
        const i = pickOption(f.els.map((el) => labelOf(el) || el.value), value);
        const on = f.els.find((el) => el.checked);
        const now = on ? labelOf(on) || on.value : "";
        if (i < 0) return { id, ok: false, why: "option", now };
        if (dry) return { id, ok: true, text: labelOf(f.els[i]) || f.els[i].value, now, same: f.els[i] === on };
        if (on && on !== f.els[i] && !over) return { id, ok: false, why: "differs", now };
        if (!dry) { f.els[i].checked = true; f.els[i].dispatchEvent(new Event("input", { bubbles: true })); f.els[i].dispatchEvent(new Event("change", { bubbles: true })); mark(f.els[i]); }
        return { id, ok: true, text: labelOf(f.els[i]) || f.els[i].value };
      }
      const el = f.el;
      const now = f.kind === "select" ? (el.selectedIndex > 0 && el.value ? clean(el.options[el.selectedIndex].text) : "") : el.value.trim();
      let text = value;
      if (date && part) text = part === "day" ? String(+date[3]) : part === "month" ? String(+date[2]) : date[1];
      if (f.kind === "select") {
        const opts = [...el.options];
        let i = -1;
        if (date && part) {
          // "5", "05" or the month's name
          i = opts.findIndex((o) => [o.value, clean(o.text)].some((t) => /^\d+$/.test(t) && +t === +text));
          if (i < 0 && part === "month") i = opts.findIndex((o) => norm(o.text).split(" ").some((w) => MONTHS[+text - 1].includes(w)));
        } else {
          i = pickOption(opts.map((o) => o.text), value);
          if (i < 0) i = pickOption(opts.map((o) => o.value), value);
        }
        if (i < 0) return { id, ok: false, why: "option", now };
        if (!dry && now && el.selectedIndex !== i && !over) return { id, ok: false, why: "differs", now }; // chosen by hand since the list was made
        if (!dry) { setValue(el, opts[i].value); mark(el); }
        return { id, ok: true, text: clean(opts[i].text), now, same: el.selectedIndex === i };
      }
      if (date && !part) text = dateText(value, f, el);
      else if (date && part && f.kind === "text" && part !== "year") text = text.padStart(2, "0");
      const max = el.maxLength > 0 ? el.maxLength : 0;
      if (max && text.length > max) return { id, ok: false, why: "long", text, now };
      const same = clean(now) === clean(text); // exactly: an e-mail with another dot is another e-mail
      if (!dry && now && !same && !over) return { id, ok: false, why: "differs", now }; // typed by hand since the list was made
      if (!dry) {
        setValue(el, text);
        if (el.value !== text) { if (!el.value) return { id, ok: false, why: "rejected", text }; text = el.value; } // a number or date field that refused it
        mark(el);
      }
      return { id, ok: true, text, now, same };
    });
  }

  // ---------- the button that leads on ----------
  // The whole text of the button must be one of these ...
  const GO = /^((speichern|sichern) (und )?)?(weiter|fortfahren|nachste[rs]?( seite| schritt)?)$|^(save (and )?)?(next|continue)( step| page)?$|^(kaydet ve )?(ileri|devam|devam et|sonraki)$/;
  // ... and nothing about it may hint at sending, paying, confirming or deleting: not its text, not its
  // label for screen readers, not its tooltip, not where it leads, not the dialog it sits in.
  const STOP = /\b(absend|abschick|einreich|verbindlich|bezahl|zahlung|zahlen|kostenpflichtig|zahlungspflichtig|kaufen|bestell|bestatig|losch|abbrech|abmeld|submit|send|pay|purchase|buy|order|checkout|final|confirm|delete|remove|cancel|log ?out|sign ?out|gonder|ode|satin|onayla|sil|iptal)/;
  const BUTTONS = "button, input[type=submit], input[type=button], a[role=button]";
  /** What a person reads on the button: its text, plus anything a style sheet adds before or after it. */
  function shown(b) {
    const extra = ["::before", "::after"].map((p) => getComputedStyle(b, p).content).filter((c) => c && c !== "none" && c !== "normal").map((c) => c.replace(/^["']|["']$/g, "")).join(" ");
    return clean((b.tagName === "INPUT" ? b.value : b.innerText || b.getAttribute("aria-label") || b.getAttribute("title") || "") + " " + extra);
  }
  /** Everything that says what the button does. */
  function about(b) {
    const box = b.closest("dialog, [role=dialog], [role=alertdialog], [aria-modal=true]");
    return norm([shown(b), b.getAttribute("aria-label"), b.getAttribute("title"), b.getAttribute("formaction"), b.getAttribute("href"), b.getAttribute("name"), box ? box.innerText : ""].filter(Boolean).join(" "));
  }
  /**
   * Looks for the button that only leads to the next page. press = true clicks it; full = true only
   * when no field on the page is left empty. Returns { label, pressed, why }.
   * why: "none" no such button, "stop" the page's button sends or pays, "many" more than one fits, "empty".
   */
  function next(press, full) {
    const all = deepAll(document, BUTTONS).filter((b) => visible(b) && !b.disabled && b.getAttribute("aria-disabled") !== "true");
    const go = all.filter((b) => GO.test(norm(shown(b))) && !STOP.test(about(b)));
    // The same button at the top and at the bottom of one form is one button.
    const one = go.length && go.every((b) => shown(b) === shown(go[0]) && b.form === go[0].form && b.form) ? [go[0]] : go;
    if (one.length !== 1) return { label: "", pressed: false, why: go.length ? "many" : all.some((b) => STOP.test(about(b)) && (b.type === "submit" || b.tagName === "BUTTON")) ? "stop" : "none" };
    const label = shown(one[0]);
    if (!press) return { label, pressed: false, why: "" };
    if (full) {
      const groups = new Set(), ticked = new Set();
      const empty = deepAll(document, "input, select, textarea").some((el) => {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        if (el.disabled || el.readOnly || !visible(el) || /^(hidden|submit|button|reset|image|file|range|color|search)$/.test(type)) return false;
        if (type === "radio") { groups.add(el.name); if (el.checked) ticked.add(el.name); return false; }
        if (type === "checkbox") return el.required && !el.checked;
        if (el.tagName === "SELECT") return el.selectedIndex <= 0 || !el.value; // the first line is "please choose", as in scan()
        return !el.value.trim();
      }) || deepAll(document, "[aria-required=true]").some((el) => visible(el) && !("value" in el) && !clean(el.textContent)); // a required box built from a div
      if (empty || [...groups].some((g) => !ticked.has(g))) return { label, pressed: false, why: "empty" };
    }
    one[0].click();
    return { label, pressed: true, why: "" };
  }

  window.__mcFill = { scan, fill, next };
})();
