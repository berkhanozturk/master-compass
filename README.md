# Master Compass Germany

A free website that checks which **business and economics master's programmes in Germany** a student qualifies for.
Students enter their profile once (bachelor field, grade, ECTS per subject, languages, tests) and see, for every
programme, what they already meet and what is still missing.

- 179 programmes at 32 schools (public universities, universities of applied sciences, optional private schools), winter semester 2027/28
- Grade conversion with the modified Bavarian formula, or the grade from a uni-assist VPD
- Subject-ECTS rules, minimum grades, English/German requirements, GMAT/GRE, application windows, tuition
- Filters by field, city/university, language, tuition; mark programmes "Apply" or "Skip"
- "My applications" adds up the fees due at application (uni-assist, school fees), shows the next VPD and deadline dates and warns about per-university limits
- Every programme links to its official sources and lists facts that still need checking

## Project structure

```
master-compass/
  index.html        page markup
  styles.css        design
  app.js            eligibility logic and UI
  i18n.js           picks the interface language (English or Turkish)
  i18n/tr.js        Turkish interface texts
  data/
    SCHEMA.md       data format (read this before adding a university)
    _meta.js        cycle and last-update date
    <university>.js one file per university
build-artifact.ps1  builds artifact.html for publishing on claude.ai
serve.ps1           local preview server (http://localhost:5173)
scripts/
  check-data.js     data check used by GitHub Actions (node scripts/check-data.js)
```

## Run locally

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

Then open http://localhost:5173.

## Plan and calendar

"My applications" shows the chosen programmes as dated steps: when to request the uni-assist VPD, when
each portal opens and each deadline. "Add to calendar (.ics)" downloads those steps as all-day events with
reminders; the file is built in the browser and nothing is sent anywhere.

## Tracking

Each chosen programme has a status you set yourself: preparing, submitted, admitted, waiting list or
rejected. Once an application is submitted, its dates leave the step list and the calendar file. The
status is kept in this browser only.

## Documents

"My applications" lists the kinds of document the chosen programmes ask for (transcript, CV, language
certificate, ...). Tick what is ready; each card then shows how many of its documents are still missing.
`docs.js` maps the free-text document lines of the data to these kinds. Lines it cannot map are
programme-specific forms and stay on the card. No files are stored or uploaded, only the ticks.

## Applying step by step (`apply.html`)

Three parts, all rendered by `apply.js`:

- **My details**: the applicant's personal, school, bachelor and language details, entered once and kept in
  this browser (`master-compass-person-v1`). Every value has a copy button.
- **Step by step**: a fixed checklist per chosen programme, built from the route in the data (uni-assist,
  VPD, the university's own portal). It cannot know what a portal really looks like.
- **Live helper**: the applicant gives a screenshot of the portal screen (file, paste, or a shared tab that
  can be watched for changes). A Gemini model, called from the browser with the applicant's own API key,
  names the screen, maps each visible field to a saved detail and says what to press next. The model gets
  the screenshot and the names of the saved fields, never their values; the page fills the values in locally.

Nothing here logs in, submits or pays. The applicant does that.

## Auto-fill (`extension/`)

A browser extension (Chrome or Edge on a computer, Manifest V3, no build step) that writes the saved details
into the fields of a portal page. `apply.html` has an "Auto-fill" tab that hands the folder over as a .zip
(`zip.js` writes it in the browser); it is loaded with "Load unpacked".

- `core.js` runs in the page: it lists the form fields (label, kind, options, filled or empty) and writes
  values. Dates follow the field (`TT.MM.JJJJ`, `MM/JJJJ`, a date input, or day/month/year split over three
  fields); choices are matched by text ("Türkiye" finds "Türkei", "Male" finds "männlich").
- `panel.js` is the side panel: it imports the details from the `apply.html` tab, decides which detail
  belongs in which field (simple rules for names, birth, passport and address; a Gemini model for the rest
  if a key is set), shows the list, and fills on request.
- The model gets the field labels and the names of the saved details, never the values, and no screenshot.
- It never presses a button, ticks a box, types into a password field or uploads a file. Access is
  `activeTab`: only the tab on which the icon was clicked.

`practice.html` is a made-up three-page application form in German for trying the guide, the live helper
and the extension without touching a real portal. Nothing typed there is sent.

## Languages

The interface is in English and Turkish. The language follows the browser, the EN/TR switch in the header, or
`?lang=tr` in the address (handy for links in Turkish ads). English is the source text: `app.js` marks every
interface text with the `T` tag and `i18n/tr.js` maps the English text to Turkish. Programme details
(requirements, routes, documents) are not translated; they stay as on the official pages.

To add a text, write it in English in `app.js` or `index.html` and add the Turkish line to `i18n/tr.js`.
The data check fails if a translation is missing.

## Data

All requirements come from official university pages and admission regulations. They change every year, so every
card shows a "last checked" date and links to the official source. Always confirm on the official page before applying.

## Automatic checks (GitHub Actions)

- **Data check** (`scripts/check-data.js`): runs on every push. It also checks that every interface text has a translation. On `main` it runs before publishing, so broken data
  never reaches the live site. It also warns about deadlines that have passed and data not checked for a year.
- **Link check** (`.github/workflows/check-links.yml`): every Monday it tests all official links in the data and opens a
  "Broken links" issue if some fail. It closes the issue once they work again. Start it by hand from the Actions tab.
- `main` is protected against force-pushes and deletion.
