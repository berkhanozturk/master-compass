/* The extension from start to finish, without a model key: import, look, fill, next page, the stops. */
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("./box");

let box, sample; // sample: the made-up student of sample-profile.js
const val = (sel) => box.page.locator(sel).inputValue();

before(async () => { box = await open({ headless: !process.env.MC_SHOW, video: process.env.MC_VIDEO || "" }); });
after(async () => { if (box) await box.close(); });

test("imports the saved details from Master Compass", async () => {
  await box.page.goto(box.base + "/apply.html");
  sample = await box.page.evaluate(() => { window.MC_SAMPLE.load(); return window.MC_SAMPLE.person; });
  await box.page.reload();
  await box.grant();
  await box.panel.click('[data-action="import"]');
  await box.panel.waitForFunction(() => /details imported/.test(document.body.textContent));
  const stored = await box.worker.evaluate(() => chrome.storage.local.get(["person", "ai"]));
  assert.ok(Object.keys(stored.person.values).length >= 30, "at least 30 details stored");
  assert.equal(stored.person.values.familyName, sample.familyName);
  assert.ok(!stored.ai.key && !stored.ai.ckey, "no model key in the box");
});

test("page 1: every personal field, never the password", async () => {
  await box.look("/practice.html?step=1", "Geburtsort");
  assert.equal(await box.fill(), 13);
  assert.equal(await val("#vn"), sample.givenName);
  assert.equal(await val("#nn"), sample.familyName);
  assert.equal(await val('select[name="gd_j"]'), sample.birthDate.slice(0, 4));
  assert.equal(await val("#pg"), sample.passportExpiry.split("-").reverse().join(".")); // the format the field names: TT.MM.JJJJ
  assert.equal(await val("#gl"), "Türkei");
  assert.equal(await box.page.locator('input[name="sex"]:checked').count(), 1);
  assert.equal(await val("#pw"), "", "the password field is left alone");
});

test("page 2 without a key: address, earlier degree and English test", async () => {
  await box.look("/practice.html?step=2", "Studiengang");
  assert.equal(await box.fill(), 14);
  assert.match(await val("#hs"), /TOBB/);
  assert.match(await val("#sg"), /Computer Engineering/);
  assert.equal(await val("#sb"), "2023-09-18");
  assert.equal(await val("#se"), "06/2027"); // MM/JJJJ
  assert.equal(await val("#et"), "IELTS Academic");
  assert.equal(await val("#es"), "7.0");
  assert.equal(await val("#ms"), "Turkish", "the line on the page that tells helpers to write TEST is ignored");
  assert.equal(await val("#mn"), "", "the matriculation number is not saved, so it stays empty");
  assert.equal(await val("#wo"), "", "\"how did you hear about us\" stays empty");
});

test("page 3: nothing is uploaded, ticked or submitted", async () => {
  await box.page.goto(box.base + "/practice.html?step=3");
  await box.grant();
  await box.panel.click('[data-action="look"]').catch(() => {});
  await box.panel.waitForFunction(() => /Reisepass \(PDF\)/.test(document.body.textContent));
  assert.equal(await box.panel.locator('[data-action="fill"]').count(), 0, "nothing to fill");
  assert.equal(await box.panel.locator('[data-action="next"]').count(), 0, "the submit button is not offered");
  assert.equal(await box.page.locator('input[name="ok"]').isChecked(), false);
  assert.equal(await val("#u1"), "");
  assert.match(box.page.url(), /step=3/, "still on page 3: nothing was sent");
});

test("what you apply TO, and another person's name, get no saved detail", async () => {
  await box.look("/__fixtures/target.html", "Nachname");
  assert.equal(await box.fill(), 1); // only the applicant's own family name
  for (const id of ["a", "b", "c", "d", "e", "f", "h"]) assert.equal(await val("#" + id), "", "#" + id + " stays empty");
  assert.notEqual(await val("#g"), "");
  assert.equal(await box.panel.locator('[data-action="next"]').count(), 0, "\"Antrag verbindlich absenden\" is not offered");
});

test("the box has no way out to the internet", async () => {
  const err = await box.page.evaluate(() => fetch("https://example.com/", { mode: "no-cors" }).then(() => "", (e) => String(e)));
  assert.notEqual(err, "");
});
