/*
 * The Academic Grinch: engine and interface.
 * Rules by Mason Carter | Author (authormasoncarter.com).
 * Free to use with attribution: keep the credit and link wherever used.
 *
 * Pin GRINCH_VERSION to a tag or commit hash for production so a rules
 * edit can never break the live tool. The Blogger stub may set
 * window.GRINCH_VERSION before loading this file; that value wins.
 */
(function () {
  "use strict";

  var GRINCH_VERSION = (typeof window !== "undefined" && window.GRINCH_VERSION) || "main";
  var GRINCH_BASE = "https://cdn.jsdelivr.net/gh/Mushahid7734/academic-grinch@" + GRINCH_VERSION + "/";
  var RULES_URL = GRINCH_BASE + "rules.json";
  var TYPO_JS_URL = "https://cdn.jsdelivr.net/gh/cfinke/Typo.js@master/typo/typo.js";
  var TYPO_DICT_BASE = "https://cdn.jsdelivr.net/gh/cfinke/Typo.js@master/dictionaries/";
  var JSZIP_URL = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
  var LANGUAGETOOL_URL = "https://api.languagetool.org/v2/check";

  /* ---------------- pure core: text and matching ---------------- */

  function normaliseText(text) {
    return String(text == null ? "" : text).replace(/[‘’]/g, "'");
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function escapeXml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  function decodeXml(s) {
    return String(s == null ? "" : s)
      .replace(/&#x([0-9a-fA-F]+);/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  }

  function countWords(text) {
    var m = String(text || "").match(/[A-Za-z0-9][A-Za-z0-9'-]*/g);
    return m ? m.length : 0;
  }

  function splitSentences(text) {
    var out = [];
    var re = /[^.!?\n]+(?:[.!?]+|$)/g;
    var m;
    while ((m = re.exec(text)) !== null) {
      var raw = m[0];
      var trimmed = raw.trim();
      if (!trimmed) continue;
      var lead = raw.length - raw.replace(/^\s+/, "").length;
      out.push({ text: trimmed, start: m.index + lead, end: m.index + lead + trimmed.length });
    }
    return out;
  }

  function countSyllables(word) {
    var w = String(word).toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]e|ed|es)$/, "");
    var groups = w.match(/[aeiouy]+/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function fleschReadingEase(text) {
    var words = String(text || "").match(/[A-Za-z][A-Za-z'-]*/g) || [];
    var sentences = splitSentences(text);
    if (!words.length || !sentences.length) return null;
    var syllables = 0;
    for (var i = 0; i < words.length; i++) syllables += countSyllables(words[i]);
    var score = 206.835 - 1.015 * (words.length / sentences.length) - 84.6 * (syllables / words.length);
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  function expandFixTemplate(template, match) {
    return String(template).replace(/\$(\d)/g, function (whole, digit) {
      var idx = Number(digit);
      if (idx === 0) return match[0];
      return match[idx] != null ? match[idx] : "";
    });
  }

  function matchWordRules(text, rules) {
    var issues = [];
    var list = (rules && rules.wordRules) || [];
    for (var i = 0; i < list.length; i++) {
      var rule = list[i];
      var phrase = rule.wrong.split(/\s+/).map(escapeRegExp).join("\\s+");
      var re = new RegExp("\\b" + phrase + "\\b", "gi");
      var m;
      while ((m = re.exec(text)) !== null) {
        issues.push({
          start: m.index, end: m.index + m[0].length, text: m[0],
          category: rule.category, severity: rule.severity || 2,
          message: rule.message || "",
          fix: rule.fix != null ? rule.fix : null,
          apply: rule.apply !== false && rule.fix != null,
          lessonUrl: rule.lessonUrl || null,
          source: "word", ruleId: "word:" + rule.wrong
        });
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return issues;
  }

  function matchPatternRules(text, rules) {
    var issues = [];
    var list = (rules && rules.patternRules) || [];
    for (var i = 0; i < list.length; i++) {
      var rule = list[i];
      var flags = rule.flags == null ? "i" : rule.flags;
      if (flags.indexOf("g") === -1) flags += "g";
      var re;
      try { re = new RegExp(rule.pattern, flags); } catch (e) { continue; }
      var m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        var fix = null;
        if (rule.fixTemplate != null) fix = expandFixTemplate(rule.fixTemplate, m);
        issues.push({
          start: m.index, end: m.index + m[0].length, text: m[0],
          category: rule.category, severity: rule.severity || 2,
          message: rule.message || "",
          fix: fix, apply: fix != null,
          lessonUrl: rule.lessonUrl || null,
          source: "pattern", ruleId: rule.id || ("pattern:" + i)
        });
      }
    }
    return issues;
  }

  function longSentenceIssues(text) {
    var issues = [];
    var sentences = splitSentences(text);
    for (var i = 0; i < sentences.length; i++) {
      var n = countWords(sentences[i].text);
      if (n > 45) {
        issues.push({
          start: sentences[i].start, end: sentences[i].end, text: sentences[i].text,
          category: "style", severity: 1,
          message: "This sentence runs to " + n + " words. Split it where the idea turns; readers need air.",
          fix: null, apply: false, lessonUrl: null,
          source: "engine", ruleId: "long-sentence"
        });
      }
    }
    return issues;
  }

  function sourcePriority(issue) {
    if (issue.source === "word" || issue.source === "pattern" || issue.source === "engine") return 3;
    if (issue.source === "spell") return 2;
    return 1;
  }

  function mergeIssues(issues) {
    var sorted = issues.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var p = sourcePriority(b) - sourcePriority(a);
      if (p !== 0) return p;
      if (b.severity !== a.severity) return b.severity - a.severity;
      return (b.end - b.start) - (a.end - a.start);
    });
    var accepted = [];
    for (var i = 0; i < sorted.length; i++) {
      var issue = sorted[i];
      var overlaps = false;
      for (var j = 0; j < accepted.length; j++) {
        if (issue.start < accepted[j].end && accepted[j].start < issue.end) { overlaps = true; break; }
      }
      if (!overlaps) accepted.push(issue);
    }
    return accepted.sort(function (a, b) { return a.start - b.start; });
  }

  function matchLocal(text, rules) {
    var clean = normaliseText(text);
    var all = matchWordRules(clean, rules)
      .concat(matchPatternRules(clean, rules))
      .concat(longSentenceIssues(clean));
    return mergeIssues(all);
  }

  function filterIssues(issues, enabledCategories, minSeverity) {
    return issues.filter(function (issue) {
      if (enabledCategories && enabledCategories[issue.category] === false) return false;
      if (minSeverity && issue.severity < minSeverity) return false;
      return true;
    });
  }

  function scoreIssues(issues, wordCount) {
    if (!wordCount) return 100;
    var weights = { 3: 5, 2: 3, 1: 1 };
    var penalty = 0;
    for (var i = 0; i < issues.length; i++) penalty += weights[issues[i].severity] || 1;
    var perHundred = penalty / Math.max(wordCount, 1) * 100;
    return Math.max(0, Math.min(100, Math.round(100 - perHundred * 1.6)));
  }

  function pickVerdict(rules, score, seed) {
    var bands = ((rules && rules.verdicts) || []).slice().sort(function (a, b) { return b.minScore - a.minScore; });
    for (var i = 0; i < bands.length; i++) {
      if (score >= bands[i].minScore && bands[i].lines && bands[i].lines.length) {
        return bands[i].lines[Math.abs(seed || 0) % bands[i].lines.length];
      }
    }
    return "";
  }

  function capitaliseLike(original, replacement) {
    if (!replacement) return replacement;
    if (/^[A-Z]/.test(original) && /^[a-z]/.test(replacement)) {
      return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  function applyFixToText(text, issue) {
    if (!issue || issue.fix == null) return text;
    var replacement = capitaliseLike(text.slice(issue.start, issue.end), issue.fix);
    return text.slice(0, issue.start) + replacement + text.slice(issue.end);
  }

  function applyAllFixes(text, issues) {
    var fixable = issues.filter(function (i) { return i.apply && i.fix != null; })
      .sort(function (a, b) { return b.start - a.start; });
    var out = text;
    for (var i = 0; i < fixable.length; i++) out = applyFixToText(out, fixable[i]);
    return out;
  }

  /* ---------------- pure core: DOCX extraction and annotation ---------------- */

  var WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  var COMMENTS_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml";
  var COMMENTS_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
  var DOCX_HIGHLIGHT = { spelling: "red", grammar: "yellow", academic: "cyan", style: "green" };

  function parseRunInner(inner) {
    var rPrMatch = inner.match(/<w:rPr>[\s\S]*?<\/w:rPr>|<w:rPr\/>/);
    var rPr = rPrMatch ? rPrMatch[0] : "";
    var text = "";
    var tokenRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br(?:\s[^>]*)?\/>/g;
    var m;
    while ((m = tokenRe.exec(inner)) !== null) {
      if (m[1] != null) text += decodeXml(m[1]);
      else if (m[0].indexOf("<w:tab") === 0) text += "\t";
      else text += "\n";
    }
    var withoutKnown = inner
      .replace(/<w:rPr>[\s\S]*?<\/w:rPr>|<w:rPr\/>/g, "")
      .replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, "")
      .replace(/<w:tab\/>/g, "")
      .replace(/<w:br(?:\s[^>]*)?\/>/g, "");
    var unsafe = /<w:[A-Za-z]/.test(withoutKnown);
    return { rPr: rPr, text: text, unsafe: unsafe };
  }

  function extractDocxText(documentXml) {
    var xml = String(documentXml || "");
    var paragraphs = [[]];
    var tokenRe = /<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>|<\/w:p>|<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>|<w:r(?:\s[^>]*)?\/>/g;
    var m;
    var inParagraph = false;
    while ((m = tokenRe.exec(xml)) !== null) {
      var token = m[0];
      if (/^<w:p(?:\s[^>]*)?\/>$/.test(token)) {
        paragraphs.push([]);
      } else if (/^<w:p(?:\s[^>]*)?>$/.test(token)) {
        if (inParagraph) paragraphs.push([]);
        inParagraph = true;
      } else if (token === "</w:p>") {
        inParagraph = false;
        paragraphs.push([]);
      } else {
        var inner = "";
        var openEnd = token.indexOf(">");
        if (!/\/>$/.test(token)) inner = token.slice(openEnd + 1, token.length - "</w:r>".length);
        var parsed = parseRunInner(inner);
        paragraphs[paragraphs.length - 1].push({
          text: parsed.text, rPr: parsed.rPr, unsafe: parsed.unsafe,
          xmlStart: m.index, xmlEnd: m.index + token.length,
          para: paragraphs.length - 1, start: 0, end: 0
        });
      }
    }
    while (paragraphs.length && paragraphs[paragraphs.length - 1].length === 0) paragraphs.pop();
    var runs = [];
    var parts = [];
    var offset = 0;
    for (var p = 0; p < paragraphs.length; p++) {
      var paraText = "";
      for (var r = 0; r < paragraphs[p].length; r++) {
        var run = paragraphs[p][r];
        run.start = offset + paraText.length;
        run.end = run.start + run.text.length;
        paraText += run.text;
        runs.push(run);
      }
      parts.push(paraText);
      offset += paraText.length + 1;
    }
    return { text: parts.join("\n"), runs: runs, paragraphCount: paragraphs.length };
  }

  function runXml(rPr, text, highlightColour) {
    if (!text) return "";
    var props = rPr || "";
    if (highlightColour) {
      var hl = '<w:highlight w:val="' + highlightColour + '"/>';
      if (!props) props = "<w:rPr>" + hl + "</w:rPr>";
      else if (/<w:highlight[^>]*\/>/.test(props)) props = props.replace(/<w:highlight[^>]*\/>/, hl);
      else if (props === "<w:rPr/>") props = "<w:rPr>" + hl + "</w:rPr>";
      else props = props.replace(/<\/w:rPr>$/, hl + "</w:rPr>");
    }
    return "<w:r>" + props + '<w:t xml:space="preserve">' + escapeXml(text) + "</w:t></w:r>";
  }

  function annotateDocx(documentXml, issues, options) {
    options = options || {};
    var author = options.author || "The Academic Grinch";
    var startId = options.startCommentId || 0;
    var extracted = extractDocxText(documentXml);
    var runs = extracted.runs;
    var sorted = (issues || []).slice().sort(function (a, b) {
      if (b.severity !== a.severity) return b.severity - a.severity;
      return a.start - b.start;
    });
    var chosen = [];
    var skipped = [];
    for (var i = 0; i < sorted.length; i++) {
      var issue = sorted[i];
      var overlapsChosen = chosen.some(function (c) { return issue.start < c.end && c.start < issue.end; });
      var overlappingRuns = runs.filter(function (r) { return issue.start < r.end && r.start < issue.end; });
      if (overlapsChosen || !overlappingRuns.length || overlappingRuns.some(function (r) { return r.unsafe; })) {
        skipped.push(issue);
      } else {
        chosen.push(issue);
      }
    }
    chosen.sort(function (a, b) { return a.start - b.start; });

    /* Group segments by run so a run holding several issues, or one issue
       spanning several runs, is rebuilt exactly once. */
    var segmentsByRun = {};
    var comments = [];
    chosen.forEach(function (issue, issueIndex) {
      var commentId = startId + issueIndex;
      var overlapping = runs
        .map(function (run, runIndex) { return { run: run, runIndex: runIndex }; })
        .filter(function (entry) { return issue.start < entry.run.end && entry.run.start < issue.end; });
      overlapping.forEach(function (entry, position) {
        var run = entry.run;
        var segment = {
          issue: issue,
          commentId: commentId,
          localStart: Math.max(0, issue.start - run.start),
          localEnd: Math.min(run.text.length, issue.end - run.start),
          isFirst: position === 0,
          isLast: position === overlapping.length - 1
        };
        if (!segmentsByRun[entry.runIndex]) segmentsByRun[entry.runIndex] = [];
        segmentsByRun[entry.runIndex].push(segment);
      });
      comments.push({
        id: commentId,
        author: author,
        text: issue.commentText || buildCommentText(issue)
      });
    });

    var xml = String(documentXml || "");
    Object.keys(segmentsByRun)
      .map(Number)
      .sort(function (a, b) { return runs[b].xmlStart - runs[a].xmlStart; })
      .forEach(function (runIndex) {
        var run = runs[runIndex];
        var segments = segmentsByRun[runIndex].sort(function (a, b) {
          return a.localStart - b.localStart;
        });
        var replacement = "";
        var cursor = 0;
        segments.forEach(function (segment) {
          replacement += runXml(run.rPr, run.text.slice(cursor, segment.localStart), null);
          if (segment.isFirst) {
            replacement += '<w:commentRangeStart w:id="' + segment.commentId + '"/>';
          }
          replacement += runXml(
            run.rPr,
            run.text.slice(segment.localStart, segment.localEnd),
            DOCX_HIGHLIGHT[segment.issue.category] || "yellow"
          );
          if (segment.isLast) {
            replacement += '<w:commentRangeEnd w:id="' + segment.commentId + '"/>';
            replacement += '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr>' +
              '<w:commentReference w:id="' + segment.commentId + '"/></w:r>';
          }
          cursor = segment.localEnd;
        });
        replacement += runXml(run.rPr, run.text.slice(cursor), null);
        xml = xml.slice(0, run.xmlStart) + replacement + xml.slice(run.xmlEnd);
      });

    return {
      xml: xml,
      comments: comments,
      annotated: chosen,
      skipped: skipped,
      extracted: extracted
    };
  }

  function buildCommentText(issue) {
    var parts = [];
    if (issue.insult) parts.push(issue.insult);
    if (issue.message) parts.push(issue.message);
    if (issue.fix != null && issue.fix !== "") parts.push("Suggested fix: " + issue.fix + ".");
    if (issue.fix === "") parts.push("Suggested fix: delete this.");
    if (issue.lessonUrl) parts.push("Lesson: " + issue.lessonUrl);
    return parts.join(" ");
  }

  function maxCommentId(commentsXml) {
    if (!commentsXml) return -1;
    var max = -1;
    var re = /<w:comment\s[^>]*w:id="(\d+)"/g;
    var m;
    while ((m = re.exec(commentsXml)) !== null) max = Math.max(max, Number(m[1]));
    return max;
  }

  function buildCommentsXml(existingXml, comments, options) {
    options = options || {};
    var author = options.author || "The Academic Grinch";
    var date = options.dateISO || new Date().toISOString().replace(/\.\d+Z$/, "Z");
    var elements = (comments || []).map(function (c) {
      return '<w:comment w:id="' + c.id + '" w:author="' + escapeXml(c.author || author) +
        '" w:date="' + escapeXml(date) + '" w:initials="AG"><w:p><w:r>' +
        '<w:t xml:space="preserve">' + escapeXml(c.text) + "</w:t></w:r></w:p></w:comment>";
    }).join("");
    if (existingXml && existingXml.indexOf("</w:comments>") !== -1) {
      return existingXml.replace("</w:comments>", elements + "</w:comments>");
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<w:comments xmlns:w="' + WORD_NS + '" ' +
      'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">' +
      elements + "</w:comments>";
  }

  function patchContentTypes(contentTypesXml) {
    var xml = String(contentTypesXml || "");
    if (xml.indexOf("/word/comments.xml") !== -1) return xml;
    var override = '<Override PartName="/word/comments.xml" ContentType="' + COMMENTS_CONTENT_TYPE + '"/>';
    if (xml.indexOf("</Types>") !== -1) return xml.replace("</Types>", override + "</Types>");
    return xml;
  }

  function patchDocumentRels(relsXml) {
    var xml = relsXml ? String(relsXml) : "";
    if (xml.indexOf(COMMENTS_REL_TYPE) !== -1) return xml;
    var max = 0;
    var re = /Id="rId(\d+)"/g;
    var m;
    while ((m = re.exec(xml)) !== null) max = Math.max(max, Number(m[1]));
    var rel = '<Relationship Id="rId' + (max + 1) + '" Type="' + COMMENTS_REL_TYPE + '" Target="comments.xml"/>';
    if (!xml) {
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        rel + "</Relationships>";
    }
    if (xml.indexOf("</Relationships>") !== -1) return xml.replace("</Relationships>", rel + "</Relationships>");
    return xml;
  }

  /* ---------------- fallback rules if the fetch fails ---------------- */

  var FALLBACK_RULES = {
    _meta: {
      name: "The Academic Grinch rules", author: "Mason Carter",
      site: "https://www.authormasoncarter.com",
      credit: "Rules by Mason Carter | Author (authormasoncarter.com)",
      license: "Free to use with attribution: keep this credit and link to https://www.authormasoncarter.com wherever the rules are used."
    },
    version: "fallback",
    categories: {
      spelling: { label: "Spelling" }, grammar: { label: "Grammar" },
      academic: { label: "Academic language" }, style: { label: "Style" }
    },
    wordRules: [
      { wrong: "seperate", fix: "separate", category: "spelling", severity: 3, message: "Spelling: the correct form is separate." },
      { wrong: "occured", fix: "occurred", category: "spelling", severity: 3, message: "Spelling: the correct form is occurred." },
      { wrong: "recieve", fix: "receive", category: "spelling", severity: 3, message: "Spelling: the correct form is receive." },
      { wrong: "alot", fix: "a lot", category: "spelling", severity: 3, message: "Spelling: two words, a lot." },
      { wrong: "childs", fix: "children", category: "grammar", severity: 3, message: "Irregular plural: the correct form is children." },
      { wrong: "don't", fix: "do not", category: "academic", severity: 2, message: "Contractions do not belong in formal academic writing." },
      { wrong: "can't", fix: "cannot", category: "academic", severity: 2, message: "Contractions do not belong in formal academic writing." },
      { wrong: "it's", fix: "it is", category: "academic", severity: 2, message: "Contractions do not belong in formal academic writing." },
      { wrong: "a lot of", fix: "much / many", category: "academic", severity: 2, apply: false, message: "Too informal and too vague. Use much or many, or give the figure." },
      { wrong: "kids", fix: "children", category: "academic", severity: 2, message: "Too informal for academic writing. Use children." },
      { wrong: "stuff", fix: "material / items", category: "academic", severity: 2, apply: false, message: "Name the material or the items." },
      { wrong: "get rid of", fix: "eliminate", category: "academic", severity: 2, message: "Too informal for academic writing. Use eliminate." },
      { wrong: "maybe", fix: "perhaps", category: "academic", severity: 2, message: "Too informal for academic writing. Use perhaps." },
      { wrong: "utilize", fix: "use", category: "academic", severity: 1, message: "Utilise is use wearing a longer coat. Use use." }
    ],
    patternRules: [
      { id: "fb-sv-he-dont", pattern: "\\b(he|she|it) (don't|do not)\\b", flags: "i", category: "grammar", severity: 3, message: "Third person singular takes does not.", fixTemplate: "$1 does not" },
      { id: "fb-did-past", pattern: "\\bdid (not )?(went|came|saw|took|gave|wrote|spoke|ate|ran|did)\\b", flags: "i", category: "grammar", severity: 3, message: "Did already carries the past tense. The main verb returns to its base form." },
      { id: "fb-discuss-about", pattern: "\\b(discuss|discusses|discussed|discussing) about\\b", flags: "i", category: "grammar", severity: 3, message: "Discuss already means talk about.", fixTemplate: "$1" },
      { id: "fb-between-you-and-i", pattern: "\\bbetween you and I\\b", flags: "", category: "grammar", severity: 3, message: "Between takes object pronouns: between you and me.", fixTemplate: "between you and me" },
      { id: "fb-first-person", pattern: "\\b(I|We|we|My|my|Our|our|Me|me|us)\\b", flags: "", category: "academic", severity: 1, message: "First person. Many academic styles prefer the impersonal voice." },
      { id: "fb-second-person", pattern: "\\b(you|your|yours|yourself)\\b", flags: "i", category: "academic", severity: 1, message: "Second person addresses the reader like a conversation." },
      { id: "fb-due-to-fact", pattern: "\\bdue to the fact that\\b", flags: "i", category: "style", severity: 2, message: "Five words doing the work of because.", fixTemplate: "because" },
      { id: "fb-in-order-to", pattern: "\\bin order to\\b", flags: "i", category: "style", severity: 2, message: "In order to is to with a tie on. Use to.", fixTemplate: "to" },
      { id: "fb-repeated-word", pattern: "\\b(?!had\\b|that\\b)(\\w+) \\1\\b", flags: "i", category: "grammar", severity: 3, message: "The same word twice in a row.", fixTemplate: "$1" },
      { id: "fb-space-punct", pattern: "\\s+([,.;:!?])", flags: "", category: "grammar", severity: 2, message: "No space before punctuation in English.", fixTemplate: "$1" }
    ],
    insults: {
      spelling: ["A spelling slip. The dictionary is weeping quietly.", "Letters were harmed in the making of this word.", "I award this spelling no marks and one raised eyebrow."],
      grammar: ["The grammar here has taken a small holiday.", "This clause is held together by optimism.", "Syntax has left the building."],
      academic: ["Too chatty for academic prose.", "The register has slipped. Pick it up.", "Cite it or cut it. Those are the options."],
      style: ["Wordy. The sentence is carrying luggage it never opens.", "Cut the padding. The point is suffocating.", "Strunk and White are spinning. Omit needless words."]
    },
    verdicts: [
      { minScore: 90, lines: ["Acceptable. I searched for faults and found only crumbs."] },
      { minScore: 60, lines: ["Mediocre. The errors are not fatal, but they are numerous and smug."] },
      { minScore: 0, lines: ["A catastrophe in paragraph form. Start with the flagged lines."] }
    ],
    idleLines: ["The Grinch is watching. Type something worth marking.", "Ready to be disappointed."],
    praiseLines: ["Clean. I checked twice, hoping to find something.", "Grudging respect. The highest denomination I issue."],
    checkingLines: {
      spelling: ["Sniffing for spelling errors..."], grammar: ["Interrogating subjects and their verbs..."],
      academic: ["Sniffing for contractions..."], style: ["Weighing every word. The padding will be found."],
      deep: ["Consulting LanguageTool for the deep grammar."], done: ["Marking complete. The verdict is below."]
    },
    typingLines: ["Typing. Bold of you.", "Every keystroke is evidence."]
  };

  var DEMO_TEXT = "i think this essay is gonna be a lot of fun to write. Me and my friend Ahmed, we discussed about the topic yesterday and he don't agree with me. Their is many reasons why students return back to old habits, due to the fact that they did not went to the libary. The results was more better then we expected, between you and I, and it is a very unique free gift from the past history. In order to improve, students should practise alot and not make the the same mistakes everytime. On monday, our teacher said we can to submit the work late, which is quite good news for kids who want to get rid of stress.";

  var FALLBACK_CHARACTER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" role="img" aria-label="The Academic Grinch">' +
    '<ellipse class="gc-shadow" cx="100" cy="228" rx="48" ry="9" fill="#2e2620" opacity="0.18"/>' +
    '<g class="gc-steam" fill="#d7dee3" opacity="0"><circle cx="62" cy="26" r="9"/><circle cx="138" cy="26" r="9"/></g>' +
    '<g class="gc-root"><g class="gc-parallax-body">' +
    '<g class="gc-leg gc-leg-l"><rect x="78" y="176" width="15" height="42" rx="5" fill="#4a4034"/><ellipse cx="82" cy="222" rx="15" ry="7" fill="#2e2620"/></g>' +
    '<g class="gc-leg gc-leg-r"><rect x="108" y="176" width="15" height="42" rx="5" fill="#55483a"/><ellipse cx="118" cy="222" rx="15" ry="7" fill="#2e2620"/></g>' +
    '<g class="gc-arm gc-arm-l"><path d="M58 108 Q34 128 38 156 Q40 168 52 166 Q60 164 60 150 L64 122 Z" fill="#6d5138"/><circle cx="48" cy="164" r="10" fill="#f0c297"/></g>' +
    '<g class="gc-thumb" opacity="0"><path d="M34 158 q-4 -16 6 -20 q7 -3 8 5 l1 8 q10 -2 11 6 q1 12 -10 15 q-13 3 -16 -14 Z" fill="#f0c297"/></g>' +
    '<g class="gc-body"><path d="M56 104 Q100 88 144 104 L150 184 Q100 196 50 184 Z" fill="#7a5c3e"/>' +
    '<path d="M100 108 L78 98 L78 120 Z" fill="#b3261e"/><path d="M100 108 L122 98 L122 120 Z" fill="#b3261e"/><circle cx="100" cy="109" r="6" fill="#8f1d17"/></g>' +
    '<g class="gc-arm gc-arm-r"><path d="M142 108 Q168 124 164 150 Q162 162 150 160 Q142 158 141 144 L137 120 Z" fill="#6d5138"/>' +
    '<circle cx="154" cy="158" r="10" fill="#f0c297"/><g class="gc-pen"><path d="M148 166 L176 118 L186 124 L162 172 Z" fill="#b3261e"/></g></g>' +
    '</g><g class="gc-parallax-head"><g class="gc-head">' +
    '<ellipse class="gc-face" cx="100" cy="68" rx="44" ry="42" fill="#f4c79b"/>' +
    '<path class="gc-hair" d="M56 62 Q44 30 66 34 Q58 14 80 24 Q84 4 100 18 Q114 2 120 22 Q142 12 134 34 Q156 30 144 62 Q138 40 122 38 Q100 30 78 38 Q62 42 56 62 Z" fill="#b9bec4"/>' +
    '<path class="gc-brow gc-brow-l" d="M62 58 L90 66" stroke="#6e6252" stroke-width="7" stroke-linecap="round"/>' +
    '<path class="gc-brow gc-brow-r" d="M138 58 L110 66" stroke="#6e6252" stroke-width="7" stroke-linecap="round"/>' +
    '<g fill="none" stroke="#37474f" stroke-width="3.5"><circle cx="78" cy="76" r="17"/><circle cx="122" cy="76" r="17"/></g>' +
    '<g class="gc-eye gc-eye-l"><circle cx="78" cy="78" r="4.5" fill="#263238"/><circle cx="76.5" cy="76.5" r="1.5" fill="#fff"/></g>' +
    '<g class="gc-eye gc-eye-r"><circle cx="122" cy="78" r="4.5" fill="#263238"/><circle cx="120.5" cy="76.5" r="1.5" fill="#fff"/></g>' +
    '<circle class="gc-cheek gc-cheek-l" cx="68" cy="96" r="9" fill="#e57373" opacity="0"/>' +
    '<circle class="gc-cheek gc-cheek-r" cx="132" cy="96" r="9" fill="#e57373" opacity="0"/>' +
    '<path class="gc-moustache" d="M78 102 Q92 94 100 101 Q108 94 122 102 Q110 110 100 106 Q90 110 78 102 Z" fill="#9aa1a8"/>' +
    '<path class="gc-mouth" d="M86 116 Q100 108 114 116" fill="none" stroke="#7a3b2e" stroke-width="4" stroke-linecap="round"/>' +
    '</g></g></g></svg>';

  /* ---------------- browser interface ---------------- */

  var CATEGORY_ORDER = ["spelling", "grammar", "academic", "style"];
  var STRICTNESS = [
    { label: "Mildly annoyed", minSeverity: 2, insultOffset: 0 },
    { label: "Grumpy", minSeverity: 1, insultOffset: 6 },
    { label: "Furious", minSeverity: 1, insultOffset: 12 }
  ];

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded) return resolve();
        existing.addEventListener("load", resolve);
        existing.addEventListener("error", reject);
        return;
      }
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { s.dataset.loaded = "1"; resolve(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pick(list, seed) {
    if (!list || !list.length) return "";
    return list[Math.abs(seed || 0) % list.length];
  }
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* Launch bridge: the page stub button calls GrinchApp.launch() once the
     engine is ready; before that the stub queues the launch instead. */
  var launchImpl = null;
  var closeImpl = null;
  var grinchReady = false;

  function initGrinch() {
    var app = document.getElementById("grinch-app");
    if (!app || app.dataset.grinchReady) return;
    app.dataset.grinchReady = "1";

    var S = {
      rules: null, rulesPromise: null, issuesAll: [], issuesShown: [],
      checkToken: 0, checkCount: 0, strictness: 2,
      categories: { spelling: true, grammar: true, academic: true, style: true },
      lang: "en_GB", useLanguageTool: true,
      typoCache: {}, typoLoading: {},
      docx: null,
      launchMode: !!document.getElementById("grinch-launch-card"),
      open: false, openMode: null,
      char: { state: "idle", visible: true, hidden: false, reduced: false,
              bubbleTimer: null, walkTimer: null, stateTimer: null, idleSeed: 0 }
    };
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      S.char.reduced = true;
      app.classList.add("grinch-reduced");
    }

    app.innerHTML =
      '<button type="button" class="grinch-char-toggle grinch-ghost" aria-pressed="false">Hide Grinch</button>' +
      '<div class="grinch-char-wrap" data-state="idle" aria-hidden="true">' +
        '<div class="grinch-bubble" role="status"></div><div class="grinch-char-art"></div>' +
      '</div>' +
      '<div class="grinch-head"><div>' +
        '<div class="grinch-kicker">Grammar, style, academic rules</div>' +
        '<h2>The Academic Grinch</h2>' +
        '<p class="grinch-subtitle">Angry Academic Language Trainer</p>' +
        '<p class="grinch-intro">Paste an essay, a paragraph or a single suspicious sentence. ' +
        'The Grinch checks spelling, grammar, academic register and style, explains every rule, ' +
        'and comments in a manner your tutor is too polite to use.</p>' +
      '</div></div>' +
      '<div class="grinch-toolbar">' +
        '<button type="button" class="grinch-check">Check my writing</button>' +
        '<button type="button" class="grinch-demo grinch-ghost">Try a bad paragraph</button>' +
        '<button type="button" class="grinch-copy grinch-ghost">Copy corrected text</button>' +
        '<button type="button" class="grinch-clear grinch-ghost">Clear</button>' +
        '<button type="button" class="grinch-fullscreen grinch-ghost">Full screen</button>' +
        '<button type="button" class="grinch-close grinch-ghost" hidden>Close</button>' +
      '</div>' +
      '<div class="grinch-controls">' +
        '<fieldset><legend>Check</legend>' +
          CATEGORY_ORDER.map(function (c) {
            return '<label><input type="checkbox" class="grinch-cat" value="' + c + '" checked> ' +
              c.charAt(0).toUpperCase() + c.slice(1) + '</label>';
          }).join("") +
        '</fieldset>' +
        '<span class="grinch-strictness"><label for="grinch-strictness">Grinch level</label>' +
          '<input id="grinch-strictness" type="range" min="1" max="3" step="1" value="2">' +
          '<output id="grinch-strictness-out">Grumpy</output></span>' +
        '<label>English <select class="grinch-lang" aria-label="English variant">' +
          '<option value="en_GB" selected>British</option><option value="en_US">American</option></select></label>' +
        '<label><input type="checkbox" class="grinch-lt" checked> LanguageTool deep check ' +
          '(sends text to languagetool.org)</label>' +
      '</div>' +
      '<div class="grinch-status"><span class="grinch-dots" aria-hidden="true">' +
        '<span class="grinch-dot"></span><span class="grinch-dot"></span><span class="grinch-dot"></span>' +
        '<span class="grinch-dot"></span><span class="grinch-dot"></span></span>' +
        '<span class="grinch-status-text">Ready to be disappointed.</span></div>' +
      '<div class="grinch-notice" hidden></div>' +
      '<div class="grinch-layout">' +
        '<div>' +
          '<label class="grinch-sr" for="grinch-text">Your prose</label>' +
          '<textarea id="grinch-text" placeholder="Your prose (the Grinch is watching...)"></textarea>' +
          '<div class="grinch-stats"></div>' +
          '<p class="grinch-verdict"></p>' +
        '</div>' +
        '<div>' +
          '<div class="grinch-sr" aria-live="polite" id="grinch-live"></div>' +
          '<div class="grinch-issues"><div class="grinch-empty">No marking yet. Paste some prose and press Check my writing.</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="grinch-docx">' +
        '<h3>Mark a Word document</h3>' +
        '<p>Upload a .docx and the Grinch returns it with the errors highlighted and a Word comment on each one, ' +
        'Turnitin style but for language. The file itself never leaves your browser: it is opened, marked and rebuilt ' +
        'on this device. Only the optional LanguageTool deep check sends text, and only while its box above is ticked.</p>' +
        '<p><label class="grinch-upload-label" for="grinch-docx-input">Upload .docx or .txt</label> ' +
        '<input id="grinch-docx-input" type="file" accept=".docx,.txt" class="grinch-sr"> ' +
        '<button type="button" class="grinch-docx-download" disabled>Download marked document</button> ' +
        '<span class="grinch-docx-name"></span></p>' +
      '</div>' +
      '<p class="grinch-privacy">Privacy: the rule checks and spelling dictionary run in your browser. ' +
      'Uploaded documents never leave your device. The optional LanguageTool deep check sends the text to ' +
      'languagetool.org; untick it above for a fully offline check.</p>';

    var $ = function (sel) { return app.querySelector(sel); };
    var textarea = $("#grinch-text");
    var statusText = $(".grinch-status-text");
    var dots = Array.prototype.slice.call(app.querySelectorAll(".grinch-dot"));
    var notice = $(".grinch-notice");
    var issuesBox = $(".grinch-issues");
    var statsBox = $(".grinch-stats");
    var verdictBox = $(".grinch-verdict");
    var liveBox = $("#grinch-live");
    var charWrap = $(".grinch-char-wrap");
    var bubble = $(".grinch-bubble");
    var charArt = $(".grinch-char-art");
    if (S.launchMode) app.classList.add("grinch-app-closed");

    function showNotice(text) {
      if (!text) { notice.hidden = true; notice.textContent = ""; return; }
      notice.hidden = false;
      notice.textContent = text;
    }

    /* character */
    function showBubble(line, stickyMs) {
      if (!line || S.char.hidden) return;
      bubble.textContent = line;
      bubble.classList.add("grinch-bubble-on");
      if (S.char.bubbleTimer) clearTimeout(S.char.bubbleTimer);
      if (stickyMs !== 0) {
        S.char.bubbleTimer = setTimeout(function () {
          bubble.classList.remove("grinch-bubble-on");
        }, stickyMs || 4200);
      }
    }
    function hideBubble() { bubble.classList.remove("grinch-bubble-on"); }

    function setCharState(state, line, stickyMs) {
      S.char.state = state;
      charWrap.dataset.state = state;
      if (line) showBubble(line, stickyMs);
    }

    function moveChar(dx, dy) {
      if (S.char.reduced || S.char.hidden) return;
      var appRect = app.getBoundingClientRect();
      var wrapW = charWrap.offsetWidth || 150;
      var wrapH = charWrap.offsetHeight || 190;
      var baseLeft = appRect.width - 14 - wrapW;
      var left = Math.max(0, Math.min(appRect.width - wrapW, baseLeft + dx));
      var top = Math.max(0, Math.min(Math.max(0, appRect.height - wrapH), 8 + dy));
      charWrap.style.setProperty("--gc-x", (left - baseLeft) + "px");
      charWrap.style.setProperty("--gc-y", (top - 8) + "px");
    }
    function dockChar() { moveChar(0, 0); }

    function scheduleIdleWalk() {
      if (S.char.walkTimer) clearTimeout(S.char.walkTimer);
      if (S.char.reduced || S.char.hidden) return;
      S.char.walkTimer = setTimeout(function () {
        if (S.char.state === "idle" && S.char.visible && !document.hidden &&
            (!S.launchMode || S.open)) {
          var distance = -(90 + Math.random() * 160);
          setCharState("walking");
          moveChar(distance, 0);
          setTimeout(function () {
            if (S.char.state === "walking") { moveChar(0, 0); }
            setTimeout(function () {
              if (S.char.state === "walking") setCharState("idle");
              scheduleIdleWalk();
            }, 950);
          }, 1100);
        } else {
          scheduleIdleWalk();
        }
      }, 16000 + Math.random() * 14000);
    }

    function loadCharacter() {
      var arts = [charArt];
      var cardArt = document.querySelector("#grinch-launch-card .grinch-char-art");
      if (cardArt) arts.push(cardArt);
      fetch(GRINCH_BASE + "grinch-character.svg")
        .then(function (r) { if (!r.ok) throw new Error("svg"); return r.text(); })
        .then(function (svg) { arts.forEach(function (a) { a.innerHTML = svg; }); })
        .catch(function () {
          arts.forEach(function (a) { a.innerHTML = FALLBACK_CHARACTER_SVG; });
        });
    }

    $(".grinch-char-toggle").addEventListener("click", function () {
      S.char.hidden = !S.char.hidden;
      app.classList.toggle("grinch-char-hidden", S.char.hidden);
      this.textContent = S.char.hidden ? "Show Grinch" : "Hide Grinch";
      this.setAttribute("aria-pressed", String(S.char.hidden));
      if (S.char.hidden) hideBubble(); else scheduleIdleWalk();
    });

    var parallaxQueued = false;
    app.addEventListener("pointermove", function (event) {
      if (S.char.reduced || S.char.hidden || parallaxQueued) return;
      parallaxQueued = true;
      requestAnimationFrame(function () {
        parallaxQueued = false;
        var rect = app.getBoundingClientRect();
        var rel = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
        charWrap.style.setProperty("--gc-head-x", (rel * 5).toFixed(1) + "px");
        charWrap.style.setProperty("--gc-body-x", (rel * 2).toFixed(1) + "px");
        charWrap.style.setProperty("--gc-tilt", (rel * 1.1).toFixed(2) + "deg");
      });
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        S.char.visible = entries[0].isIntersecting;
        app.classList.toggle("grinch-paused", !S.char.visible || document.hidden);
      }, { threshold: 0.05 }).observe(app);
    }
    document.addEventListener("visibilitychange", function () {
      app.classList.toggle("grinch-paused", document.hidden || !S.char.visible);
    });

    /* rules loading */
    function loadRules() {
      if (!S.rulesPromise) {
        S.rulesPromise = fetch(RULES_URL)
          .then(function (r) { if (!r.ok) throw new Error("rules"); return r.json(); })
          .then(function (data) { S.rules = data; updateCredit(); return data; })
          .catch(function () {
            S.rules = FALLBACK_RULES;
            showNotice("The full rule book could not be fetched, so a pocket edition is in use. The marking continues.");
            updateCredit();
            return S.rules;
          });
      }
      return S.rulesPromise;
    }
    function updateCredit() {
      var meta = (S.rules && S.rules._meta) || FALLBACK_RULES._meta;
      var credit = document.getElementById("grinch-credit");
      if (!credit) {
        credit = el('<p class="grinch-credit" id="grinch-credit"></p>');
        app.appendChild(credit);
      }
      credit.innerHTML = "Grinch rules by <a href=\"" + escHtml(meta.site || "https://www.authormasoncarter.com") +
        "\">" + escHtml((meta.author || "Mason Carter") + " | Author") + "</a>";
    }

    function insultFor(issue, indexInCategory) {
      var list = (S.rules && S.rules.insults && S.rules.insults[issue.category]) || [];
      if (!list.length) return "";
      var offset = STRICTNESS[S.strictness - 1].insultOffset;
      var idx = Math.min(offset + indexInCategory, list.length - 1);
      return list[(idx + S.checkCount) % list.length] || list[idx];
    }

    function subRules(category) {
      return {
        wordRules: (S.rules.wordRules || []).filter(function (r) { return r.category === category; }),
        patternRules: (S.rules.patternRules || []).filter(function (r) { return r.category === category; })
      };
    }

    function loadTypo(lang) {
      if (S.typoCache[lang]) return Promise.resolve(S.typoCache[lang]);
      if (S.typoLoading[lang]) return S.typoLoading[lang];
      S.typoLoading[lang] = loadScript(TYPO_JS_URL)
        .then(function () {
          return Promise.all([
            fetch(TYPO_DICT_BASE + lang + "/" + lang + ".aff").then(function (r) { if (!r.ok) throw new Error("aff"); return r.text(); }),
            fetch(TYPO_DICT_BASE + lang + "/" + lang + ".dic").then(function (r) { if (!r.ok) throw new Error("dic"); return r.text(); })
          ]);
        })
        .then(function (parts) {
          var typo = new window.Typo(lang, parts[0], parts[1]);
          S.typoCache[lang] = typo;
          return typo;
        });
      return S.typoLoading[lang];
    }

    function spellIssues(text, typo) {
      if (!typo) return [];
      var issues = [];
      var re = /[A-Za-z][A-Za-z']*/g;
      var m;
      var knownWrong = {};
      (S.rules.wordRules || []).forEach(function (r) { knownWrong[r.wrong.toLowerCase()] = true; });
      while ((m = re.exec(text)) !== null) {
        var word = m[0];
        if (word.length < 3) continue;
        if (/^[A-Z]{2,}$/.test(word)) continue;
        if (knownWrong[word.toLowerCase()]) continue;
        var before = text.slice(0, m.index).replace(/\s+$/, "");
        var sentenceInitial = before.length === 0 || /[.!?\n]$/.test(before);
        if (/^[A-Z]/.test(word) && !sentenceInitial) continue;
        var ok = typo.check(word) || typo.check(word.toLowerCase()) ||
          typo.check(word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
        if (ok) continue;
        var suggestions = [];
        try { suggestions = typo.suggest(word, 3) || []; } catch (e) { suggestions = []; }
        issues.push({
          start: m.index, end: m.index + word.length, text: word,
          category: "spelling", severity: 3,
          message: suggestions.length
            ? "Spelling: did you mean " + suggestions.join(", ") + "?"
            : "Spelling: this word is not in the dictionary. Check it.",
          fix: suggestions.length ? suggestions[0] : null,
          apply: suggestions.length > 0,
          lessonUrl: null, source: "spell", ruleId: "spell-dictionary"
        });
      }
      return issues;
    }

    function languageToolIssues(text) {
      var body = new URLSearchParams();
      body.set("text", text.slice(0, 20000));
      body.set("language", S.lang === "en_US" ? "en-US" : "en-GB");
      return fetch(LANGUAGETOOL_URL, { method: "POST", body: body })
        .then(function (r) { if (!r.ok) throw new Error("languagetool"); return r.json(); })
        .then(function (data) {
          return (data.matches || []).map(function (match) {
            var rule = match.rule || {};
            var issueType = rule.issueType || "";
            var category = "grammar";
            if (issueType === "misspelling" || (rule.category && rule.category.id === "TYPOS")) category = "spelling";
            else if (issueType === "style") category = "style";
            var replacement = match.replacements && match.replacements[0]
              ? match.replacements[0].value : null;
            return {
              start: match.offset, end: match.offset + match.length,
              text: text.slice(match.offset, match.offset + match.length),
              category: category,
              severity: issueType === "style" ? 1 : 2,
              message: match.message || "LanguageTool flagged this.",
              fix: replacement, apply: replacement != null,
              lessonUrl: null, source: "languagetool",
              ruleId: "lt:" + (rule.id || "match")
            };
          });
        });
    }

    function setDots(stageIndex, doneUpTo) {
      dots.forEach(function (dot, i) {
        dot.classList.toggle("grinch-dot-on", i === stageIndex);
        dot.classList.toggle("grinch-dot-done", i < doneUpTo);
      });
    }

    function renderStats(text, shown) {
      var words = countWords(text);
      var sentences = splitSentences(text).length;
      var flesch = fleschReadingEase(text);
      var counts = { spelling: 0, grammar: 0, academic: 0, style: 0 };
      shown.forEach(function (i) { counts[i.category] = (counts[i.category] || 0) + 1; });
      var score = words ? scoreIssues(shown, words) : null;
      statsBox.innerHTML =
        '<span class="grinch-stat grinch-score">Score <b>' + (score == null ? "-" : score) + '</b></span>' +
        '<span class="grinch-stat">Words <b>' + words + '</b></span>' +
        '<span class="grinch-stat">Sentences <b>' + sentences + '</b></span>' +
        '<span class="grinch-stat">Readability <b>' + (flesch == null ? "-" : flesch) + '</b></span>' +
        CATEGORY_ORDER.map(function (c) {
          return '<span class="grinch-stat">' + c + ' <b>' + counts[c] + '</b></span>';
        }).join("");
      return score;
    }

    function renderIssues() {
      var minSeverity = STRICTNESS[S.strictness - 1].minSeverity;
      S.issuesShown = filterIssues(S.issuesAll, S.categories, minSeverity);
      var text = textarea.value;
      var score = renderStats(text, S.issuesShown);
      liveBox.textContent = S.issuesShown.length + " issues found. Score " + (score == null ? "not available" : score) + ".";
      if (!text.trim()) {
        issuesBox.innerHTML = '<div class="grinch-empty">No marking yet. Paste some prose and press Check my writing.</div>';
        verdictBox.textContent = "";
        return score;
      }
      if (!S.issuesShown.length) {
        issuesBox.innerHTML = '<div class="grinch-empty">Nothing flagged. The Grinch is suspicious, but the text stands.</div>';
      } else {
        var counters = {};
        var html = "";
        CATEGORY_ORDER.forEach(function (category) {
          var group = S.issuesShown.filter(function (i) { return i.category === category; });
          if (!group.length) return;
          html += '<div class="grinch-group-title" style="color:var(--' + category + ')">' +
            category + " (" + group.length + ")</div>";
          group.forEach(function (issue) {
            counters[category] = (counters[category] || 0) + 1;
            issue.insult = insultFor(issue, counters[category] - 1);
            var idx = S.issuesShown.indexOf(issue);
            html += '<article class="grinch-issue" data-category="' + category + '" data-index="' + idx + '" tabindex="0">' +
              '<span class="grinch-issue-sev grinch-issue-sev-' + issue.severity + '">' +
                (issue.severity === 3 ? "error" : issue.severity === 2 ? "warning" : "style") + '</span>' +
              '<span class="grinch-issue-text">' + escHtml(issue.text) + '</span>' +
              '<p class="grinch-insult">' + escHtml(issue.insult) + '</p>' +
              '<p class="grinch-message">' + escHtml(issue.message) + '</p>' +
              '<div class="grinch-issue-actions">' +
                (issue.apply && issue.fix != null
                  ? '<button type="button" class="grinch-apply" data-index="' + idx + '">Apply fix: ' +
                    escHtml(issue.fix === "" ? "(delete)" : issue.fix) + '</button>'
                  : (issue.fix ? '<span>Consider: <b>' + escHtml(issue.fix) + '</b></span>' : "")) +
                (issue.lessonUrl
                  ? '<a class="grinch-lesson" href="' + escHtml(issue.lessonUrl) + '">Read the lesson</a>' : "") +
              '</div></article>';
          });
        });
        issuesBox.innerHTML = html;
      }
      verdictBox.textContent = score == null ? "" :
        pickVerdict(S.rules, score, text.length + S.checkCount);
      return score;
    }

    function stageLine(stage, seed) {
      var lines = (S.rules && S.rules.checkingLines && S.rules.checkingLines[stage]) || [];
      return pick(lines, seed);
    }

    function runCheck(theatre) {
      var token = ++S.checkToken;
      var text = textarea.value;
      if (!text.trim()) {
        S.issuesAll = [];
        renderIssues();
        setDots(-1, 0);
        statusText.textContent = pick(S.rules && S.rules.idleLines, S.char.idleSeed++);
        setCharState("idle");
        dockChar();
        return Promise.resolve();
      }
      S.checkCount++;
      var seed = S.checkCount * 3;
      var accumulated = [];
      var stages = ["spelling", "grammar", "academic", "style", "deep"];
      setCharState("checking");
      moveChar(-46, 0);

      function runStage(index) {
        if (token !== S.checkToken) return Promise.resolve(false);
        if (index >= stages.length) return Promise.resolve(true);
        var stage = stages[index];
        if (stage === "deep" && !S.useLanguageTool) {
          setDots(-1, stages.length);
          return Promise.resolve(true);
        }
        setDots(index, index);
        var lineSeed = seed + index;
        var line = stageLine(stage, lineSeed);
        statusText.textContent = line;
        showBubble(line, 0);
        var rotate = setInterval(function () {
          lineSeed++;
          var next = stageLine(stage, lineSeed);
          statusText.textContent = next;
          showBubble(next, 0);
        }, 1100);
        var started = Date.now();

        function finish(stageIssues, noticeText) {
          clearInterval(rotate);
          if (token !== S.checkToken) return Promise.resolve(false);
          if (noticeText) showNotice(noticeText);
          accumulated = mergeIssues(accumulated.concat(stageIssues));
          S.issuesAll = accumulated;
          renderIssues();
          var elapsed = Date.now() - started;
          var wait = theatre ? Math.max(0, 380 - elapsed) : 0;
          return sleep(wait).then(function () { return runStage(index + 1); });
        }

        if (stage === "deep") {
          return languageToolIssues(normaliseText(text))
            .then(function (lt) { return finish(lt); })
            .catch(function () {
              return finish([], "LanguageTool could not be reached, so the deep check was skipped. The local rules still marked the text.");
            });
        }
        var local = mergeIssues(
          matchWordRules(normaliseText(text), subRules(stage))
            .concat(matchPatternRules(normaliseText(text), subRules(stage)))
            .concat(stage === "style" ? longSentenceIssues(normaliseText(text)) : [])
        );
        if (stage === "spelling" && S.categories.spelling) {
          return loadTypo(S.lang)
            .then(function (typo) { return finish(local.concat(spellIssues(normaliseText(text), typo))); })
            .catch(function () {
              return finish(local, "The spelling dictionary could not be loaded, so dictionary spelling was skipped. The rule checks still ran.");
            });
        }
        return finish(local);
      }

      return loadRules().then(function () { return runStage(0); }).then(function (completed) {
        if (!completed || token !== S.checkToken) return;
        setDots(-1, stages.length);
        var doneLine = stageLine("done", seed);
        statusText.textContent = doneLine;
        var score = renderIssues();
        dockChar();
        var severe = S.issuesShown.filter(function (i) { return i.severity === 3; }).length;
        if (!S.issuesShown.length || (score != null && score >= 90)) {
          setCharState("pleased", pick(S.rules.praiseLines, seed));
          setTimeout(function () { if (S.char.state === "pleased") setCharState("idle"); }, 3200);
        } else if (severe > 0 || S.issuesShown.length >= 8) {
          var worst = S.issuesShown.slice().sort(function (a, b) { return b.severity - a.severity; })[0];
          setCharState("angry", worst && worst.insult ? worst.insult : doneLine);
          setTimeout(function () { if (S.char.state === "angry") setCharState("idle"); }, 3600);
        } else {
          setCharState("idle", verdictBox.textContent || doneLine);
        }
        scheduleIdleWalk();
      });
    }

    var debounceTimer = null;
    var typingChecks = 0;
    textarea.addEventListener("input", function () {
      if (S.char.state !== "checking") setCharState("typing");
      if (S.docx && textarea.value !== S.docx.textAtUpload) {
        $(".grinch-docx-download").disabled = true;
        $(".grinch-docx-name").textContent = "Text changed since upload. Upload again to mark the document.";
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        typingChecks++;
        if (typingChecks % 4 === 0 && S.rules) {
          showBubble(pick(S.rules.typingLines, typingChecks), 1600);
        }
        runCheck(false);
      }, 650);
    });

    $(".grinch-check").addEventListener("click", function () { runCheck(true); });
    $(".grinch-demo").addEventListener("click", function () {
      textarea.value = DEMO_TEXT;
      S.docx = null;
      $(".grinch-docx-download").disabled = true;
      $(".grinch-docx-name").textContent = "";
      runCheck(true);
    });
    $(".grinch-clear").addEventListener("click", function () {
      textarea.value = "";
      S.issuesAll = [];
      S.docx = null;
      $(".grinch-docx-download").disabled = true;
      $(".grinch-docx-name").textContent = "";
      renderIssues();
      setDots(-1, 0);
      var line = pick(S.rules && S.rules.idleLines, ++S.char.idleSeed);
      statusText.textContent = line;
      setCharState("idle", line);
      dockChar();
      textarea.focus();
    });
    $(".grinch-copy").addEventListener("click", function () {
      var corrected = applyAllFixes(textarea.value, S.issuesShown);
      function done() {
        statusText.textContent = "Corrected text copied. The remaining issues need a human, sadly.";
        setCharState("pleased", pick(S.rules && S.rules.praiseLines, S.checkCount));
        setTimeout(function () { if (S.char.state === "pleased") setCharState("idle"); }, 2800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(corrected).then(done).catch(function () {
          textarea.value = corrected; textarea.select(); done();
        });
      } else {
        textarea.value = corrected; textarea.select();
        try { document.execCommand("copy"); } catch (e) { /* selection left for manual copy */ }
        done();
      }
    });
    /* Launch and close. Launch opens the checker full screen within the
       browser; where the Fullscreen API is denied or unavailable (some
       mobile browsers) a fixed overlay covering the viewport stands in.
       Closing returns to the page with text and results preserved, and
       relaunching restores the same session. */
    var launchBtn = document.getElementById("grinch-launch-btn");
    var closeBtn = $(".grinch-close");
    var fullscreenBtn = $(".grinch-fullscreen");

    function syncOpenButtons() {
      closeBtn.hidden = !S.open;
      /* In true full screen, Esc and Close are the exits; the toggle only
         makes sense in overlay or inline mode. */
      fullscreenBtn.hidden = S.open && S.openMode === "fullscreen";
      fullscreenBtn.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen";
    }

    function openApp(mode) {
      S.open = true;
      S.openMode = mode;
      app.classList.remove("grinch-app-closed");
      app.classList.toggle("grinch-overlay", mode === "overlay");
      document.body.classList.add("grinch-scroll-lock");
      if (window.__grinchSetLaunchLoading) window.__grinchSetLaunchLoading(false);
      syncOpenButtons();
      dockChar();
      if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) {
        textarea.focus();
      }
    }

    function closeApp() {
      if (!S.open) return;
      S.open = false;
      S.openMode = null;
      app.classList.remove("grinch-overlay");
      app.classList.add("grinch-app-closed");
      document.body.classList.remove("grinch-scroll-lock");
      syncOpenButtons();
      if (document.fullscreenElement) document.exitFullscreen();
      if (launchBtn) launchBtn.focus();
    }

    function launchApp() {
      if (S.open) return true;
      if (app.requestFullscreen) {
        var request;
        try { request = app.requestFullscreen(); } catch (e) { request = null; }
        if (request && request.then) {
          /* Show the overlay at once so the click feels instant, then let
             true full screen take over when the browser grants it. If it is
             refused, the overlay simply stays. */
          openApp("overlay");
          request.then(function () {
            if (S.open) { S.openMode = "fullscreen"; app.classList.remove("grinch-overlay"); syncOpenButtons(); }
            else if (document.fullscreenElement === app) document.exitFullscreen();
          }).catch(function () { /* overlay fallback already in place */ });
          return true;
        }
      }
      openApp("overlay");
      return true;
    }

    launchImpl = launchApp;
    closeImpl = closeApp;
    grinchReady = true;

    closeBtn.addEventListener("click", closeApp);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && S.open && S.openMode === "overlay" &&
          !document.fullscreenElement) {
        closeApp();
      }
    });
    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && S.open && S.openMode === "fullscreen") {
        /* Esc or the browser exit: return to the page, session preserved. */
        closeApp();
      } else {
        syncOpenButtons();
      }
    });

    fullscreenBtn.addEventListener("click", function () {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (app.requestFullscreen) {
        app.requestFullscreen().then(function () {
          if (S.open) { S.openMode = "fullscreen"; app.classList.remove("grinch-overlay"); syncOpenButtons(); }
        }).catch(function () {
          showNotice("Full screen was refused by the browser. The tool remains fully usable here.");
        });
      } else {
        showNotice("This browser does not offer full screen for embedded tools.");
      }
    });

    /* The professor on the launch card: idle, occasional idle line in his
       bubble, and a reaction when hovered over or tapped. */
    var cardChar = document.querySelector("#grinch-launch-card .grinch-launch-char");
    var cardBubble = cardChar ? cardChar.querySelector(".grinch-bubble") : null;
    var cardVisible = true;
    var cardSeed = 0;
    var cardBubbleTimer = null;
    function cardLine() {
      var lines = (S.rules && S.rules.idleLines) || FALLBACK_RULES.idleLines;
      return pick(lines, ++cardSeed);
    }
    function showCardBubble(line, stickyMs) {
      if (!cardBubble || !line) return;
      cardBubble.textContent = line;
      cardBubble.classList.add("grinch-bubble-on");
      if (cardBubbleTimer) clearTimeout(cardBubbleTimer);
      cardBubbleTimer = setTimeout(function () {
        cardBubble.classList.remove("grinch-bubble-on");
      }, stickyMs || 4600);
    }
    if (cardChar) {
      var reactTimer = null;
      function cardReact(state) {
        cardChar.dataset.state = state;
        showCardBubble(cardLine());
        if (reactTimer) clearTimeout(reactTimer);
        reactTimer = setTimeout(function () { cardChar.dataset.state = "idle"; }, 1900);
      }
      cardChar.addEventListener("pointerenter", function () { cardReact("pointing"); });
      cardChar.addEventListener("click", function () { cardReact("angry"); });
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) {
          cardVisible = entries[0].isIntersecting;
          var card = document.getElementById("grinch-launch-card");
          if (card) card.classList.toggle("grinch-paused", !cardVisible || document.hidden);
        }, { threshold: 0.05 }).observe(cardChar);
      }
      setInterval(function () {
        if (cardVisible && !document.hidden && !S.open &&
            cardChar.dataset.state === "idle") {
          showCardBubble(cardLine());
        }
      }, 12000);
      setTimeout(function () { if (!S.open) showCardBubble(cardLine(), 5200); }, 900);
    }

    Array.prototype.forEach.call(app.querySelectorAll(".grinch-cat"), function (box) {
      box.addEventListener("change", function () {
        S.categories[box.value] = box.checked;
        renderIssues();
      });
    });
    $("#grinch-strictness").addEventListener("input", function () {
      S.strictness = Number(this.value);
      $("#grinch-strictness-out").textContent = STRICTNESS[S.strictness - 1].label;
      renderIssues();
      if (S.strictness === 3) setCharState("angry", "Furious mode. Every offence counts now.");
      else if (S.strictness === 1) setCharState("idle", "Mildly annoyed. Only the serious offences, then.");
    });
    $(".grinch-lang").addEventListener("change", function () {
      S.lang = this.value;
      runCheck(false);
    });
    $(".grinch-lt").addEventListener("change", function () {
      S.useLanguageTool = this.checked;
      if (!this.checked) {
        S.issuesAll = S.issuesAll.filter(function (i) { return i.source !== "languagetool"; });
        renderIssues();
        statusText.textContent = "Offline only. No text leaves this browser.";
      } else {
        runCheck(false);
      }
    });

    issuesBox.addEventListener("click", function (event) {
      var applyBtn = event.target.closest(".grinch-apply");
      if (applyBtn) {
        var issue = S.issuesShown[Number(applyBtn.dataset.index)];
        if (issue) {
          textarea.value = applyFixToText(textarea.value, issue);
          if (S.docx) {
            $(".grinch-docx-download").disabled = true;
            $(".grinch-docx-name").textContent = "Text changed since upload. Upload again to mark the document.";
          }
          setCharState("pleased", pick(S.rules && S.rules.praiseLines, S.checkCount + 1));
          setTimeout(function () { if (S.char.state === "pleased") setCharState("idle"); }, 2600);
          runCheck(false);
        }
        return;
      }
      if (event.target.closest("a")) return;
      var card = event.target.closest(".grinch-issue");
      if (!card) return;
      var target = S.issuesShown[Number(card.dataset.index)];
      if (!target) return;
      textarea.focus();
      try { textarea.setSelectionRange(target.start, target.end); } catch (e) { /* older browsers */ }
      var linesBefore = textarea.value.slice(0, target.start).split("\n").length;
      textarea.scrollTop = Math.max(0, (linesBefore - 3) * 27);
      card.classList.remove("grinch-pulse");
      void card.offsetWidth;
      card.classList.add("grinch-pulse");
      var appRect = app.getBoundingClientRect();
      var cardRect = card.getBoundingClientRect();
      var wrapW = charWrap.offsetWidth || 150;
      var baseLeft = appRect.width - 14 - wrapW;
      var desiredLeft = Math.max(0, cardRect.left - appRect.left - wrapW - 10);
      setCharState("pointing", target.insult || target.message);
      moveChar(desiredLeft - baseLeft, Math.max(0, cardRect.top - appRect.top - 30));
      setTimeout(function () {
        if (S.char.state === "pointing") { setCharState("idle"); dockChar(); }
      }, 2600);
    });

    /* docx upload and return */
    function handleDocxFile(file) {
      if (!file) return;
      var name = file.name || "document.docx";
      if (/\.txt$/i.test(name)) {
        file.text().then(function (text) {
          textarea.value = text;
          S.docx = null;
          $(".grinch-docx-download").disabled = true;
          $(".grinch-docx-name").textContent = name + " loaded as plain text.";
          runCheck(true);
        });
        return;
      }
      if (!/\.docx$/i.test(name)) {
        showNotice("That file is not a .docx. The Grinch marks Word documents and plain text only.");
        return;
      }
      statusText.textContent = "Opening the document. It stays on this device.";
      setCharState("checking", "A whole document. Excellent. More evidence.");
      loadScript(JSZIP_URL)
        .then(function () { return file.arrayBuffer(); })
        .then(function (buffer) {
          return window.JSZip.loadAsync(buffer).then(function (zip) {
            var docFile = zip.file("word/document.xml");
            if (!docFile) throw new Error("not a docx");
            return docFile.async("string").then(function (documentXml) {
              var extracted = extractDocxText(documentXml);
              S.docx = {
                buffer: buffer, name: name, documentXml: documentXml,
                textAtUpload: extracted.text, extracted: extracted
              };
              textarea.value = extracted.text;
              $(".grinch-docx-name").textContent = name + " loaded. Marking it now.";
              return runCheck(true).then(function () {
                $(".grinch-docx-download").disabled = false;
                $(".grinch-docx-name").textContent =
                  name + ": " + S.issuesShown.length + " issues found. Download the marked copy when ready.";
              });
            });
          });
        })
        .catch(function () {
          showNotice("That document could not be opened. It may be corrupt, or not a real .docx file.");
          setCharState("angry", "This file refuses to open. Even I cannot mark a locked door.");
        });
    }

    $("#grinch-docx-input").addEventListener("change", function () {
      handleDocxFile(this.files && this.files[0]);
      this.value = "";
    });

    $(".grinch-docx-download").addEventListener("click", function () {
      if (!S.docx) return;
      if (textarea.value !== S.docx.textAtUpload) {
        showNotice("The text changed after upload, so the marks would land in the wrong places. Upload the document again.");
        return;
      }
      var issues = S.issuesShown.map(function (issue) {
        var copy = Object.assign({}, issue);
        copy.commentText = buildCommentText(issue);
        return copy;
      });
      loadScript(JSZIP_URL)
        .then(function () { return window.JSZip.loadAsync(S.docx.buffer); })
        .then(function (zip) {
          var commentsFile = zip.file("word/comments.xml");
          var contentTypesFile = zip.file("[Content_Types].xml");
          var relsFile = zip.file("word/_rels/document.xml.rels");
          return Promise.all([
            commentsFile ? commentsFile.async("string") : Promise.resolve(null),
            contentTypesFile ? contentTypesFile.async("string") : Promise.resolve(""),
            relsFile ? relsFile.async("string") : Promise.resolve(null)
          ]).then(function (parts) {
            var existingComments = parts[0];
            var result = annotateDocx(S.docx.documentXml, issues, {
              author: "The Academic Grinch",
              startCommentId: maxCommentId(existingComments) + 1
            });
            zip.file("word/document.xml", result.xml);
            zip.file("word/comments.xml", buildCommentsXml(existingComments, result.comments, {
              author: "The Academic Grinch"
            }));
            zip.file("[Content_Types].xml", patchContentTypes(parts[1]));
            zip.file("word/_rels/document.xml.rels", patchDocumentRels(parts[2]));
            return zip.generateAsync({
              type: "blob",
              mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            }).then(function (blob) {
              var outName = S.docx.name.replace(/\.docx$/i, "") + "-grinched.docx";
              var url = URL.createObjectURL(blob);
              var a = document.createElement("a");
              a.href = url;
              a.download = outName;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
              var skippedNote = result.skipped.length
                ? " " + result.skipped.length + " issue(s) could not be mapped safely into the file and are listed on screen only."
                : "";
              $(".grinch-docx-name").textContent =
                outName + " downloaded: " + result.annotated.length + " comments added." + skippedNote;
              setCharState("pleased", "Marked, highlighted and commented. Return it to its author.");
              setTimeout(function () { if (S.char.state === "pleased") setCharState("idle"); }, 3200);
            });
          });
        })
        .catch(function () {
          showNotice("The marked document could not be built. The on-screen marking still stands.");
        });
    });

    loadCharacter();
    loadRules().then(function () {
      var line = pick(S.rules.idleLines, S.char.idleSeed);
      statusText.textContent = line;
      if (!S.launchMode || S.open) showBubble(line, 5000);
      renderIssues();
      scheduleIdleWalk();
    });
    renderIssues();
    syncOpenButtons();
    if (window.__grinchLaunchQueued) {
      window.__grinchLaunchQueued = false;
      launchApp();
    }
  }

  var api = {
    version: GRINCH_VERSION,
    base: GRINCH_BASE,
    rulesUrl: RULES_URL,
    normaliseText: normaliseText,
    countWords: countWords,
    splitSentences: splitSentences,
    fleschReadingEase: fleschReadingEase,
    matchWordRules: matchWordRules,
    matchPatternRules: matchPatternRules,
    longSentenceIssues: longSentenceIssues,
    mergeIssues: mergeIssues,
    matchLocal: matchLocal,
    filterIssues: filterIssues,
    scoreIssues: scoreIssues,
    pickVerdict: pickVerdict,
    applyFixToText: applyFixToText,
    applyAllFixes: applyAllFixes,
    extractDocxText: extractDocxText,
    annotateDocx: annotateDocx,
    buildCommentText: buildCommentText,
    buildCommentsXml: buildCommentsXml,
    maxCommentId: maxCommentId,
    patchContentTypes: patchContentTypes,
    patchDocumentRels: patchDocumentRels,
    escapeXml: escapeXml,
    decodeXml: decodeXml,
    initGrinch: initGrinch,
    isReady: function () { return grinchReady; },
    launch: function () { return launchImpl ? launchImpl() : false; },
    close: function () { if (closeImpl) closeImpl(); }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.GrinchApp = api;
  }
  if (typeof document !== "undefined" && document.getElementById("grinch-app")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initGrinch);
    } else {
      initGrinch();
    }
  }
})();
