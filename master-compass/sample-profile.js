/* A made-up sample student, for trying the site, the guide and the extension without typing a profile.
 * Final-year computer engineering student at TOBB ETÜ (Ankara), 210 of 240 ECTS done. Every personal
 * detail is invented: e-mail at example.com, a phone and passport number that cannot exist, a made-up
 * address and school. The course names are typical examples, not the university's actual curriculum.
 *
 * "Load sample profile" on index.html and apply.html writes three things at once, all in this browser:
 *   master-compass-v1         only its `profile` (chosen programmes, statuses and documents stay)
 *   master-compass-person-v1  "My details", all fields
 *   master-compass-ects-v1    the course table of "Credits"
 * The model key (master-compass-ai-v1) is never touched.
 */
(function () {
  "use strict";

  const PROFILE_KEY = "master-compass-v1";
  const PERSON_KEY = "master-compass-person-v1";
  const ECTS_KEY = "master-compass-ects-v1";

  // Courses so far (210 ECTS). Accounting counts as business on both pages.
  const COURSES = [
    ["Calculus I", 7, "math"], ["Calculus II", 7, "math"], ["Linear Algebra", 6, "math"],
    ["Discrete Mathematics", 6, "math"], ["Differential Equations", 6, "math"],
    ["Probability and Statistics", 6, "statistics"], ["Applied Statistics for Data Science (elective)", 5, "statistics"],
    ["Physics I", 7, "engineering"], ["Physics II", 7, "engineering"], ["Electrical Circuits", 6, "engineering"],
    ["Introduction to Programming", 7, "informatics"], ["Object-Oriented Programming", 7, "informatics"],
    ["Data Structures", 7, "informatics"], ["Algorithms", 7, "informatics"], ["Digital Logic Design", 6, "informatics"],
    ["Computer Organization", 6, "informatics"], ["Operating Systems", 7, "informatics"], ["Database Systems", 7, "informatics"],
    ["Software Engineering", 7, "informatics"], ["Computer Networks", 7, "informatics"], ["Programming Languages", 6, "informatics"],
    ["Theory of Computation", 6, "informatics"], ["Artificial Intelligence", 6, "informatics"], ["Machine Learning", 6, "informatics"],
    ["Information Systems Analysis (elective)", 5, "informatics"], ["Senior Design Project I", 6, "informatics"],
    ["Engineering Economics", 5, "economics"], ["Principles of Economics (elective)", 5, "economics"],
    ["Introduction to Business Administration (elective)", 5, "business"], ["Project Management", 5, "business"],
    ["Entrepreneurship and Innovation", 4, "business"], ["Financial Accounting (elective)", 5, "accounting"],
    ["Turkish Language I and II", 4, "other"], ["Atatürk's Principles and History of the Turkish Revolution I and II", 4, "other"],
    ["Co-op Education I", 4, "other"], ["Engineering Ethics", 3, "other"],
  ].map(([name, credits, cat]) => ({ name, credits, cat }));

  // The programmes page profile: every key of its DEFAULT_PROFILE, so loading replaces it whole.
  // The subject credits are the sums of COURSES (business includes accounting).
  const PROFILE = {
    field: "quantitative",
    gradeSource: "calc",
    vpdGrade: "",
    gradeScale: "tr4",
    grade: "3.12",
    gradeMin: "2.00",
    totalEcts: "240",
    finished: "no",
    completedEcts: "210",
    "ects.business": "19",
    "ects.economics": "10",
    "ects.math": "32",
    "ects.statistics": "11",
    "ects.informatics": "103",
    "ects.accounting": "5",
    "ects.engineering": "20",
    citizenship: "nonEU",
    englishType: "ielts",
    englishScore: "7.0",
    german: "A2",
    testType: "none",
    testScore: "",
  };

  // "My details": one value for each of the fields of apply.js. Dates as YYYY-MM-DD.
  const PERSON = {
    givenName: "Mert Kaan",
    familyName: "Örnekoğlu",
    birthDate: "2005-03-14",
    birthPlace: "Eskişehir",
    birthCountry: "Türkiye",
    nationality: "Turkish",
    gender: "Male",
    passportNo: "U00000000",
    passportExpiry: "2031-08-31",
    email: "mert.ornekoglu@example.com",
    phone: "+90 555 000 00 00",
    street: "Örnek Sokak No. 1, Daire 1",
    postalCode: "06000",
    city: "Ankara",
    country: "Türkiye",
    schoolName: "Ankara Örnek Anadolu Lisesi",
    schoolCity: "Ankara, Türkiye",
    schoolCertificate: "Lise Diploması (Turkish high school diploma)",
    schoolDate: "2023-06-23",
    schoolGrade: "88.40 / 100",
    uniName: "TOBB University of Economics and Technology (TOBB ETÜ)",
    uniCity: "Ankara, Türkiye",
    degreeProgramme: "Computer Engineering (Bilgisayar Mühendisliği)",
    degreeTitle: "Bachelor of Science (B.Sc.)",
    studyStart: "2023-09-18",
    studyEnd: "2027-06-30",
    gpa: "3.12 / 4.00",
    ects: "210 of 240",
    englishTest: "IELTS Academic",
    englishScore: "7.0",
    englishDate: "2026-10-17",
    germanTest: "Goethe-Zertifikat A2",
    motherTongue: "Turkish",
  };

  const raw = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const parse = (s) => { try { const v = JSON.parse(s); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  window.MC_SAMPLE = {
    profile: PROFILE,
    person: PERSON,
    courses: COURSES,
    /**
     * True when this browser already holds a profile, details or courses that loading would replace.
     * With the profile's defaults (index.html) any changed value counts; without them (apply.html) only typed numbers do.
     */
    hasData(defaults) {
      const prof = parse(raw(PROFILE_KEY)).profile || {};
      const typed = (k) => /^(grade|vpdGrade|completedEcts|englishScore|testScore|ects\..+)$/.test(k) && String(prof[k] ?? "") !== "";
      const changed = Object.keys(prof).some((k) => (defaults ? String(prof[k] ?? "") !== String(defaults[k] ?? "") : typed(k)));
      const person = parse(raw(PERSON_KEY));
      const courses = parse(raw(ECTS_KEY)).courses;
      return changed || Object.keys(person).length > 0 || (Array.isArray(courses) && courses.length > 0);
    },
    /** Writes the sample and returns what was there before, for undo. */
    load() {
      const before = { [PROFILE_KEY]: raw(PROFILE_KEY), [PERSON_KEY]: raw(PERSON_KEY), [ECTS_KEY]: raw(ECTS_KEY) };
      const basket = parse(before[PROFILE_KEY]);
      basket.profile = { ...PROFILE };
      put(PROFILE_KEY, JSON.stringify(basket));
      put(PERSON_KEY, JSON.stringify(PERSON));
      put(ECTS_KEY, JSON.stringify({ courses: COURSES.map((c) => ({ ...c })) }));
      return before;
    },
    /** Puts back what load() returned. Programme choices made in between are kept: only the profile is restored. */
    restore(before) {
      const now = parse(raw(PROFILE_KEY));
      const old = parse(before[PROFILE_KEY]);
      if (before[PROFILE_KEY] === null && !Object.keys(now).some((k) => k !== "profile")) put(PROFILE_KEY, null);
      else { if (old.profile) now.profile = old.profile; else delete now.profile; put(PROFILE_KEY, JSON.stringify(now)); }
      put(PERSON_KEY, before[PERSON_KEY]);
      put(ECTS_KEY, before[ECTS_KEY]);
    },
    /** True when "My details" are still those of the sample student. */
    isSample(person) { return !!person && person.email === PERSON.email && person.passportNo === PERSON.passportNo; },
  };
})();
