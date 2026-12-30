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

Its parts, all rendered by `apply.js`:

- **My details**: the applicant's personal, school, bachelor and language details, entered once and kept in
  this browser (`master-compass-person-v1`). Every value has a copy button.
- **Step by step**: a fixed checklist per chosen programme, built from the route in the data (uni-assist,
  VPD, the university's own portal). It cannot know what a portal really looks like.
- **Live helper**: the applicant gives a screenshot of the portal screen (file, paste, or a shared tab that
  can be watched for changes). A model (Gemini or Claude), called from the browser with the applicant's own API key,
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
  belongs in which field (simple rules for names, birth, passport and address; a model for the rest
  if a key is set), shows the list, and fills on request.
- `llm.js` is the one place that talks to a model, shared with `apply.html`: Google Gemini or Anthropic
  Claude, chosen by the applicant, each with their own API key, called straight from the browser.
- The model gets what the page shows around its form (title, headings, labels, choices, buttons) and the
  names of the saved details; never the saved values, and no screenshot. Name, birth date, passport,
  e-mail, phone and address are blanked out of the page text before it is sent.
- Importing from an address that is not the published site or localhost asks first, and never replaces a
  key the extension already has.
- Check: fields that already hold a value are compared with the saved details in the browser; the panel
  shows where the page says something else.
- Memory: what was filled on a portal is kept per host (`chrome.storage.local`), so a page whose fields are
  all known is filled without the model. A row can be corrected by hand; the correction is kept too.
- Uploads: for each file field the panel names the document kind (the kinds of `docs.js`) and whether it is
  ticked as ready in "My applications".
- Next page: on request (a button in the panel, or an option that is off by default) it presses the one
  button whose whole text is "Weiter", "Next", "Continue" or the like. With the option it does so only
  after filling and only when no field on the page is empty. A button whose text hints at sending, paying,
  confirming or deleting (text, label, tooltip, target, surrounding dialog) is skipped. This is a
  heuristic on what the page says about its buttons.
- It never ticks a box, types into a password field or uploads a file. Access is `activeTab`: only the tab
  on which the icon was clicked.

Two more helpers on `apply.html` use the same model key, each on a button press:

- "Fill this in from my documents" (under "My details") sends photos or PDFs of the applicant's own
  documents to the model and shows the values it read. Nothing is saved until the applicant takes them.
  The documents themselves go to the model here, and the page says so.
- "Credits" is a table of the applicant's bachelor courses, each with its credits and a subject area. It
  adds them up the way the programmes count them (accounting counts as business too), shows for every
  chosen programme the courses behind each subject rule with a copy button, and can write the sums into
  the profile of the programmes page. The table is typed by hand or read from the transcript by the
  model (the transcript is sent). It is kept in this browser (`master-compass-ects-v1`).
- "Document check" takes the files prepared for one programme, lets the model name each file and what
  it can see is wrong with it, and compares them locally with the programme's document list: found,
  found with remarks, ticked as ready, missing. The files and, if saved, the applicant's name are sent.
  Nothing from the check is stored; kinds without remarks can be ticked as ready in the checklist.
- "Letter" writes a first draft of the letter of motivation for one chosen programme from the programme
  data, the applicant's notes and their study details (never name, birth, passport, address or contact).

`practice.html` is a made-up three-page application form in German for trying the guide, the live helper
and the extension without touching a real portal. Nothing typed there is sent.

"Load sample profile" (next to Reset on the programmes page, and under "My details") fills the profile, all of
"My details" and the course table with a made-up student (`sample-profile.js`), to try all of this without typing.
It asks before replacing what is there, can be undone right after, and never touches the model key.

## Testing the extension (`tests/extension/`)

The real extension, in a throwaway Chromium, against the practice portal: import, look, fill, the fields it must leave alone. The browser gets a fresh profile for every run and cannot reach the internet. No model key is used, so the tests cover what works without one.

```
cd tests/extension
set PLAYWRIGHT_BROWSERS_PATH=0
npm run setup     (once: Playwright and its own Chromium, about 700 MB, all inside this folder)
npm test
```

`set MC_SHOW=1` shows the browser window while the tests run. `box.js` says what differs from the packed extension (the click on the icon cannot be automated). Run these by hand; they are not part of the GitHub checks.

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
