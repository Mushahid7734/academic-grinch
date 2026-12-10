/* Test suite for The Academic Grinch DOCX marking.
   Builds a minimal .docx in memory, marks it with the real rule engine,
   writes the result as a zip, reads it back and verifies comments,
   highlights and package registration.
   Run: node test_docx.js
   Rules by Mason Carter | Author (authormasoncarter.com). */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const grinch = require("./grinch.js");
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "rules.json"), "utf8"));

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

/* ---- minimal zip writer and reader (store method, CRC32) ---- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ buffer[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}
function zipWrite(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, "utf8");
    const data = Buffer.from(content, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBuf.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const centralSize = central.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
}
function zipRead(buffer) {
  const files = {};
  let offset = 0;
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLength);
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = buffer.subarray(dataStart, dataStart + compressedSize);
    files[name] = (method === 8 ? zlib.inflateRawSync(data) : data).toString("utf8");
    offset = dataStart + compressedSize;
  }
  return files;
}

/* ---- fixture document ---- */
const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function run(text, rPr) {
  return "<w:r>" + (rPr || "") + '<w:t xml:space="preserve">' +
    grinch.escapeXml(text) + "</w:t></w:r>";
}
const documentXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<w:document xmlns:w="' + WORD_NS + '"><w:body>' +
  "<w:p>" + run("He don't agree with the ") +
    run("seperate", "<w:rPr><w:b/></w:rPr>") + run(" reading.") + "</w:p>" +
  "<w:p>" + run("Kids return ") + run("back") +
    run(" due to the fact that it is late.") + "</w:p>" +
  "<w:p><w:r><w:t xml:space=\"preserve\">Students are gonna</w:t>" +
    '<w:footnoteReference w:id="1"/></w:r>' + run(" fail.") + "</w:p>" +
  "</w:body></w:document>";
const contentTypes =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ' +
  'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  "</Types>";
const documentRels =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" ' +
  'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" ' +
  'Target="styles.xml"/></Relationships>';

const inputDocx = zipWrite({
  "[Content_Types].xml": contentTypes,
  "_rels/.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  "word/document.xml": documentXml,
  "word/_rels/document.xml.rels": documentRels
});
check("fixture docx builds and reads back",
  zipRead(inputDocx)["word/document.xml"] === documentXml);

/* ---- extract and mark ---- */
const extracted = grinch.extractDocxText(documentXml);
check("extracts paragraph text with run mapping",
  extracted.text ===
    "He don't agree with the seperate reading.\n" +
    "Kids return back due to the fact that it is late.\n" +
    "Students are gonna fail.",
  JSON.stringify(extracted.text));
check("unsafe run is detected",
  extracted.runs.some((r) => r.unsafe && r.text.includes("gonna")));

const issues = grinch.matchLocal(extracted.text, rules).map((issue) => {
  issue.insult = (rules.insults[issue.category] || [])[0] || "";
  issue.commentText = grinch.buildCommentText(issue);
  return issue;
});
check("engine finds the planted errors", issues.length >= 6,
  JSON.stringify(issues.map((i) => i.category + ":" + i.text)));

const result = grinch.annotateDocx(documentXml, issues, {
  author: "The Academic Grinch",
  startCommentId: 0
});
check("annotates the safely mappable issues", result.annotated.length >= 5,
  String(result.annotated.length));
check("skips the issue inside the unsafe run",
  result.skipped.some((i) => i.text.toLowerCase().includes("gonna")),
  JSON.stringify(result.skipped.map((i) => i.text)));
check("one comment per annotated issue",
  result.comments.length === result.annotated.length);
check("comment text carries insult, explanation and fix",
  result.comments.every((c) => c.text.length > 20) &&
  result.comments.some((c) => c.text.includes("Suggested fix:")));

/* ---- package the marked document and verify the zip ---- */
const commentsXml = grinch.buildCommentsXml(null, result.comments, {
  author: "The Academic Grinch"
});
const outputDocx = zipWrite({
  "[Content_Types].xml": grinch.patchContentTypes(contentTypes),
  "_rels/.rels": zipRead(inputDocx)["_rels/.rels"],
  "word/document.xml": result.xml,
  "word/comments.xml": commentsXml,
  "word/_rels/document.xml.rels": grinch.patchDocumentRels(documentRels)
});
const out = zipRead(outputDocx);

check("output zip contains word/comments.xml", typeof out["word/comments.xml"] === "string");
const commentCount = (out["word/comments.xml"].match(/<w:comment\s/g) || []).length;
check("comments.xml holds every comment", commentCount === result.comments.length,
  commentCount + " vs " + result.comments.length);
check("comment author is The Academic Grinch",
  out["word/comments.xml"].includes('w:author="The Academic Grinch"'));
check("comments part registered in [Content_Types].xml",
  out["[Content_Types].xml"].includes('PartName="/word/comments.xml"') &&
  out["[Content_Types].xml"].includes("wordprocessingml.comments+xml"));
check("comments relationship registered in document rels",
  out["word/_rels/document.xml.rels"].includes("relationships/comments") &&
  out["word/_rels/document.xml.rels"].includes('Target="comments.xml"'));

const doc = out["word/document.xml"];
for (const [category, colour] of [["spelling", "red"], ["grammar", "yellow"],
                                  ["academic", "cyan"], ["style", "green"]]) {
  check(category + " issues highlighted " + colour,
    doc.includes('<w:highlight w:val="' + colour + '"/>'));
}
const starts = (doc.match(/<w:commentRangeStart\s/g) || []).length;
const ends = (doc.match(/<w:commentRangeEnd\s/g) || []).length;
const refs = (doc.match(/<w:commentReference\s/g) || []).length;
check("comment range markers balance",
  starts === result.comments.length && ends === starts && refs === starts,
  starts + "/" + ends + "/" + refs);
check("bold formatting survives on the split run",
  /<w:rPr><w:b\/><w:highlight w:val="red"\/><\/w:rPr>/.test(doc));
check("issue spanning two runs is highlighted in both parts",
  (doc.match(/<w:highlight w:val="green"\/>/g) || []).length >= 2);
check("document text is unchanged by marking",
  grinch.extractDocxText(doc).text === extracted.text);

/* ---- existing comments are preserved and ids continue ---- */
const secondPass = grinch.annotateDocx(documentXml, issues.slice(0, 2), {
  author: "The Academic Grinch",
  startCommentId: grinch.maxCommentId(commentsXml) + 1
});
const merged = grinch.buildCommentsXml(commentsXml, secondPass.comments, {
  author: "The Academic Grinch"
});
check("existing comments preserved, new ids continue after them",
  (merged.match(/<w:comment\s/g) || []).length ===
    result.comments.length + secondPass.comments.length &&
  secondPass.comments.every((c) => c.id >= result.comments.length));
check("patching twice does not duplicate registrations",
  grinch.patchContentTypes(out["[Content_Types].xml"]) === out["[Content_Types].xml"] &&
  grinch.patchDocumentRels(out["word/_rels/document.xml.rels"]) ===
    out["word/_rels/document.xml.rels"]);
check("missing rels file is created with the comments relationship",
  grinch.patchDocumentRels(null).includes("relationships/comments"));

console.log("\n" + passed + " passed, " + failed + " failed.");
process.exit(failed ? 1 : 0);
