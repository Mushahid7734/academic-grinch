/* Test suite for The Academic Grinch rules.
   Run: node test_rules.js
   Rules by Mason Carter | Author (authormasoncarter.com). */
"use strict";
const fs = require("fs");
const path = require("path");
const grinch = require("./grinch.js");

let passed = 0;
let failed = 0;
function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log("PASS  " + name);
  } else {
    failed++;
    console.log("FAIL  " + name + (detail ? "  -- " + detail : ""));
  }
}

/* ---- rules.json structure ---- */
const rulesPath = path.join(__dirname, "rules.json");
const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));

check("rules.json parses and has a version", typeof rules.version === "string" && rules.version.length > 0);
check("_meta attribution block is present and exact",
  rules._meta &&
  rules._meta.name === "The Academic Grinch rules" &&
  rules._meta.author === "Mason Carter" &&
  rules._meta.site === "https://www.authormasoncarter.com" &&
  rules._meta.credit === "Rules by Mason Carter | Author (authormasoncarter.com)" &&
  rules._meta.license === "Free to use with attribution: keep this credit and link to https://www.authormasoncarter.com wherever the rules are used.");
check("four categories defined",
  ["spelling", "grammar", "academic", "style"].every((c) => rules.categories[c]));
check("wordRules count at least 250", rules.wordRules.length >= 250, String(rules.wordRules.length));
check("patternRules count at least 180", rules.patternRules.length >= 180, String(rules.patternRules.length));
for (const cat of ["spelling", "grammar", "academic", "style"]) {
  check("insults for " + cat + " at least 15",
    Array.isArray(rules.insults[cat]) && rules.insults[cat].length >= 15,
    String((rules.insults[cat] || []).length));
}
for (const stage of ["spelling", "grammar", "academic", "style", "deep", "done"]) {
  check("checkingLines for " + stage + " at least 8",
    Array.isArray(rules.checkingLines[stage]) && rules.checkingLines[stage].length >= 8,
    String((rules.checkingLines[stage] || []).length));
}
check("verdicts, idleLines and praiseLines present",
  rules.verdicts.length >= 4 && rules.idleLines.length >= 5 && rules.praiseLines.length >= 5);

let regexErrors = [];
for (const rule of rules.patternRules) {
  try {
    new RegExp(rule.pattern, (rule.flags || "") + "g");
  } catch (err) {
    regexErrors.push(rule.id + ": " + err.message);
  }
}
check("every pattern regex compiles", regexErrors.length === 0, regexErrors.join("; "));

let shapeErrors = [];
for (const rule of rules.wordRules) {
  if (!rule.wrong || !rule.fix || !rules.categories[rule.category] ||
      ![1, 2, 3].includes(rule.severity) || !rule.message) {
    shapeErrors.push("wordRule " + JSON.stringify(rule.wrong));
  }
}
const seenIds = new Set();
for (const rule of rules.patternRules) {
  if (!rule.id || seenIds.has(rule.id) || !rule.pattern ||
      !rules.categories[rule.category] || ![1, 2, 3].includes(rule.severity) || !rule.message) {
    shapeErrors.push("patternRule " + rule.id);
  }
  seenIds.add(rule.id);
}
check("every rule has a valid shape and unique pattern ids",
  shapeErrors.length === 0, shapeErrors.slice(0, 5).join("; "));

const allText = fs.readFileSync(rulesPath, "utf8");
check("no em dashes anywhere in rules.json", !allText.includes("\u2014"));

/* ---- positive cases: each must flag the expected text or category ---- */
const positives = [
  ["He don't agree with the reading.", "don't", "grammar"],
  ["They was late for the lecture.", "they was", "grammar"],
  ["There is many reasons for the change.", "there is many", "grammar"],
  ["The criteria is clear enough.", "criteria is", "grammar"],
  ["She did not went to the library.", "did not went", "grammar"],
  ["We discussed about the poem yesterday.", "discussed about", "grammar"],
  ["Between you and I, the draft needs work.", "between you and i", "grammar"],
  ["This draft is more better than the last.", "more better", "grammar"],
  ["A apple falls in the second stanza.", "a apple", "grammar"],
  ["An book lies open on the desk.", "an book", "grammar"],
  ["I think the ending is weak.", "i think", "academic"],
  ["The essay failed due to the fact that it lacked evidence.", "due to the fact that", "style"],
  ["Students read in order to learn.", "in order to", "style"],
  ["The free gift arrived with the journal.", "free gift", "style"],
  ["Students return back to old habits.", "return back", "style"],
  ["Their is a problem with the argument.", "their is", "grammar"],
  ["The seperate chapters confuse readers.", "seperate", "spelling"],
  ["Alot of students missed the point.", "alot", "spelling"],
  ["Kids read the poem aloud.", "kids", "academic"],
  ["Students don't cite the source.", "don't", "academic"],
  ["Me and Ahmed wrote the summary.", "me and", "grammar"],
  ["She should of cited the edition.", "should of", "grammar"],
  ["Students can to submit the work late.", "can to", "grammar"],
  ["Your going to fail the module.", "your going", "grammar"],
  ["Its a problem for the whole class.", "its a", "grammar"],
  ["The students was late again.", "students was", "grammar"],
  ["Each of the students have a copy.", "each of the students have", "grammar"],
  ["The most unique image closes the poem.", "most unique", "style"],
  ["He will went home after class.", "will went", "grammar"],
  ["Despite of the rain, the reading continued.", "despite of", "grammar"],
  ["The course comprise of ten lectures.", "comprise of", "grammar"],
  ["She is married with a teacher.", "married with", "grammar"],
  ["Success depend of effort.", "depend of", "grammar"],
  ["In the other hand, the ending resists closure.", "in the other hand", "grammar"],
  ["He arrived on yesterday.", "on yesterday", "grammar"],
  ["Explain me the rule again.", "explain me", "grammar"],
  ["Much students attended the seminar.", "much students", "grammar"],
  ["Many information was lost.", "many information", "grammar"],
  ["Less students passed this year.", "less students", "grammar"],
  ["These kind of poems reward rereading.", "these kind of", "grammar"],
  ["He could care less about metre.", "could care less", "grammar"],
  ["For all intensive purposes, the draft is done.", "intensive purposes", "grammar"],
  ["The poem , however, ends in silence.", ",", "grammar"],
  ["The the argument collapses here.", "the the", "grammar"],
  ["The seminar meets on monday.", "monday", "grammar"],
  ["The essay i wrote lacks a thesis.", "i", "grammar"],
  ["This ending is wonderful!", "!", "academic"],
  ["You can see the pattern clearly.", "you", "academic"],
  ["The poem was written by Keats.", "was written by", "academic"],
  ["The poem has 3 stanzas.", "3", "academic"],
  ["The image is very powerful.", "very powerful", "style"],
  ["There is a sense of loss in the poem.", "there is", "style"],
  ["Because the poem ends in silence.", "because", "grammar"],
  ["The poem is short, however, it is dense.", "however", "grammar"],
  ["He does not know nothing about metre.", "not know nothing", "grammar"],
  ["This draft is better then the last.", "better then", "grammar"],
  ["A lot of students missed the point.", "a lot of", "academic"],
  ["The essay is gonna fail.", "gonna", "academic"],
  ["The poet makes an examination of grief.", "makes an examination", "style"],
  ["The results was clear to everyone.", "results was", "grammar"]
];

for (const [sentence, expectedText, expectedCategory] of positives) {
  const issues = grinch.matchLocal(sentence, rules);
  const hit = issues.some((issue) =>
    issue.category === expectedCategory &&
    issue.text.toLowerCase().includes(expectedText.toLowerCase()));
  check("flags: " + sentence, hit,
    "got " + JSON.stringify(issues.map((i) => i.category + ":" + i.text)));
}

/* ---- negative cases: correct prose must produce zero local issues ---- */
const negatives = [
  "A university education broadens the mind.",
  "An hour passed before the lecture began.",
  "An honest answer deserves respect.",
  "A European writer influenced the movement.",
  "A unique voice emerges in the final stanza.",
  "A useful method appears in the second chapter.",
  "She had had enough of the argument.",
  "The claim that that method works requires evidence.",
  "Chapter 3 examines the imagery of the ode.",
  "Figure 2 shows the distribution of responses.",
  "The sample included 50 percent of the cohort.",
  "Metaphors, e.g. the rose, carry symbolic weight.",
  "The essay was written in haste.",
  "The poem explores grief, loss and memory.",
  "The theory reaches its limits in the final section.",
  "Students submitted their essays before the deadline.",
  "Keats wrote the ode in 1819.",
  "The argument depends on evidence from the text.",
  "She discussed the poem with the class.",
  "The choice between the two readings remains open.",
  "The criteria are clear and consistent.",
  "Each student has a copy of the text.",
  "The data suggest a gradual change in usage.",
  "Neither answer is fully convincing.",
  "The committee published its report in March.",
  "The ode rewards slow and careful reading.",
  "Evidence from the text supports the claim.",
  "The final stanza turns grief into acceptance.",
  "Scholars disagree about the date of composition.",
  "A careful reader notices the shift in tone."
];

for (const sentence of negatives) {
  const issues = grinch.matchLocal(sentence, rules);
  check("clean: " + sentence, issues.length === 0,
    "got " + JSON.stringify(issues.map((i) => i.category + ":" + i.text + " (" + i.ruleId + ")")));
}

/* ---- engine behaviour ---- */
const demoIssues = grinch.matchLocal(
  "i think this essay is gonna be a lot of fun alot. He don't agree, and the results was more better then expected.",
  rules);
check("engine finds many issues in a flawed paragraph", demoIssues.length >= 6,
  String(demoIssues.length));
check("score drops as issues pile up",
  grinch.scoreIssues(demoIssues, 24) < grinch.scoreIssues([], 24));
check("clean text scores 100", grinch.scoreIssues([], 100) === 100);
check("verdict exists for every score band",
  [100, 80, 65, 50, 10].every((s) => grinch.pickVerdict(rules, s, 1).length > 0));
check("applyAllFixes repairs fixable issues",
  grinch.applyAllFixes("Students return back home.",
    grinch.matchLocal("Students return back home.", rules)) === "Students return home.");
check("flesch returns a number for real prose",
  typeof grinch.fleschReadingEase("The cat sat on the mat. The dog ran home.") === "number");
check("filterIssues respects categories and severity",
  grinch.filterIssues(demoIssues, { spelling: true, grammar: false, academic: false, style: false }, 1)
    .every((i) => i.category === "spelling"));

console.log("\n" + passed + " passed, " + failed + " failed.");
process.exit(failed ? 1 : 0);
