// indexer.js - builds the sample index the Random Simpler / Random Loop devices pick from.
// Runs in the Node that ships with Max (build_two.py embeds this file in the device's [node.codebox]),
// so nothing has to be installed. It runs once per start and then exits:
//   "script start"        index if there is none, the folder changed, or the index is older than 12 hours
//   "script start force"  index now
// Each index line:  <path> TAB <codes> TAB <key>      (key: C#m, FM = major, G, or - for none)
//   codes = one letter per category chip the sample belongs to, taken from Live's own tags
//           "-"  Live has tagged the file, but with nothing a chip covers
//           "?"  Live has no tags for it -> the device falls back to matching the file name
// Outside Max:  node indexer.js [force] [--data <dir>]     (check_indexer.js does that)
const fs = require("fs"), os = require("os"), path = require("path");
let Max;
try { Max = require("max-api"); }
catch (e) { Max = { outlet: async (...a) => console.log(a.join(" ")) }; }

const WIN = process.platform === "win32", HOME = os.homedir();
const ascii = s => !/[^\x20-\x7e]/.test(s);
const argv = process.argv.slice(2), at = argv.indexOf("--data");

// Where the index lives. The device reads it with Max's file reader, which is only trusted with a
// plain ASCII path, so a user name with special characters gets the machine's shared folder instead.
function datadir() {
  if (at >= 0) return argv[at + 1];
  const own = WIN ? path.join(process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local"), "RandomSample")
                  : path.join(HOME, "Library", "Application Support", "RandomSample");
  if (ascii(own)) return own;
  return WIN ? path.join(process.env.PUBLIC || "C:\\Users\\Public", "RandomSample") : "/Users/Shared/RandomSample";
}
const DATA = datadir();
const INDEX = path.join(DATA, ".randomsample.index"), META = path.join(DATA, ".randomsample.meta"),
      WANT = path.join(DATA, ".randomsample.folder"), LOCK = path.join(DATA, ".randomsample.lock");
const LIVE_DB = WIN ? path.join(HOME, "AppData", "Local", "Ableton", "Live Database")
                    : path.join(HOME, "Library", "Application Support", "Ableton", "Live Database");
const AUDIO = /\.(wav|aif|aiff|flac|mp3|ogg)$/i;
const KEYWORD = 1801812343;            // file_type of a tag row in Live's database
const STALE_H = 12;                    // re-index in the background when the index is older than this

// Everything outside plain ASCII as %XX (UTF-8), so the files Max reads stay ASCII whatever the user
// or folder is called. dec() in randomsimpler.js undoes it. Throws on a name with broken characters.
const enc = s => s.replace(/[\ud800-\udbff][\udc00-\udfff]|[^\x20-\x7e]|%/g, encodeURIComponent);
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const fwd = s => s.split("\\").join("/");

// chip letter -> (parent tag, tag) roots in Live's tag tree; every tag below a root counts too.
// Letter order must match the TAGS list in randomsimpler.js (a = chip 1).
const CHIPS = { a: [["Drums", "Kick"]], b: [["Drums", "Snare"]], c: [["Drums", "Clap"]],
  d: [["Drums", "Hihat"]], e: [["Drums", "Cymbal"]], f: [["Drums", "Tom"]],
  g: [["Drums", "Percussion"]], h: [["Type", "Loop"], ["Drums", "Drum Loop"]],
  i: [["Sounds", "Bass"]], j: [["Sounds", "Piano & Keys"]], k: [["Sounds", "Strings"]],
  l: [["Sounds", "Pad"]], m: [["Sounds", "Lead"]],
  o: [["Sounds", "Guitar & Plucked"]], p: [["Sounds", "Brass"]],
  q: [["Sounds", "Voice"]], r: [["Sounds", "Ambience & FX"]],
  s: [["Drums", "Drum Loop"]] };
const SYNTH = "n";                     // anything Live calls "Synth ...", a Lead or a Pad, that is not a loop
const TOP = "t";                       // drum loop that Live tags "Top Drum Loop", or whose name says top / hat

// ---- key of a sample: Live's Key tags when it has them, otherwise read from the file name ----
const FLAT = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B", Fb: "E" };
const K_MODE = /(?<![A-Za-z])([A-G])([#b]?)[ _-]?(?:([Mm]aj(?:or)?)|([Mm]in(?:or)?|m))(?![a-z])/;  // E min, F#m, Cmaj
const K_WORD = /[Kk]ey[ _-]?(?:of[ _-]?)?([A-G])([#b]?)(?![A-Za-z#])/;                             // key F
const K_BRACK = /[\[(]([A-G])([#b]?)(m?)[\])]/;                                                    // [C] (F#m)
const K_ACC = /(?<![A-Za-z0-9])([A-G])([#b])(?![A-Za-z#])/;                                        // _Ab_  F#
const K_NOTE = /(?<![A-Za-z0-9])([A-G])([#b]?)-?[0-8](?![0-9A-Za-z])/;                             // C#4  D2
const note = (letter, acc) => FLAT[letter + acc] || letter + acc;

// 'C#m', 'FM' (major), 'G' (mode unknown) or ''. Sharps only; flats are converted.
function nameKey(stem, drum) {
  let m = K_MODE.exec(stem);
  if (m) return note(m[1], m[2]) + (m[3] ? "M" : "m");
  if ((m = K_WORD.exec(stem))) return note(m[1], m[2]);
  if ((m = K_BRACK.exec(stem))) return note(m[1], m[2]) + (m[3] ? "m" : "");
  if ((m = K_ACC.exec(stem))) return note(m[1], m[2]);
  if (!drum && (m = K_NOTE.exec(stem))) return note(m[1], m[2]);    // "Kick A1" is a variation number, not a pitch
  return "";
}

// How a path is compared with Live's database: lower case, one spelling for accented letters.
const norm = p => p.normalize("NFC").toLowerCase();

// lowercase path -> [chip codes, key], read from the newest Live database. Throws if unreadable.
function liveTags() {
  const dbs = fs.readdirSync(LIVE_DB).filter(n => /^Live-files-.*\.db$/.test(n))
    .map(n => path.join(LIVE_DB, n)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
  if (!dbs.length) throw new Error("no Live database found");
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbs[dbs.length - 1], { readOnly: true });
  const node = new Map(), kw = [], kids = new Map();
  for (const r of db.prepare("select file_id, parent_id, name, file_type from files").iterate()) {
    node.set(r.file_id, [r.parent_id, r.name || ""]);
    if (r.file_type === KEYWORD) kw.push(r.file_id);
  }
  for (const f of kw) { const p = node.get(f)[0]; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(f); }
  const parentName = f => { const p = node.get(node.get(f)[0]); return p ? p[1] : ""; };
  const subtree = f => {
    const out = new Set(), todo = [f];
    while (todo.length) { const x = todo.pop(); out.add(x); for (const k of kids.get(x) || []) todo.push(k); }
    return out;
  };
  const byPair = new Map();
  for (const f of kw) byPair.set(parentName(f) + "\n" + node.get(f)[1], f);
  const chipIds = {};
  for (const letter of Object.keys(CHIPS).sort()) {
    const ids = new Set();
    for (const [a, b] of CHIPS[letter]) {
      if (!byPair.has(a + "\n" + b)) throw new Error("Live's tag tree has no " + a + " > " + b + " (database format changed?)");
      for (const x of subtree(byPair.get(a + "\n" + b))) ids.add(x);
    }
    chipIds[letter] = ids;
  }
  const letters = Object.keys(chipIds).sort(), loopIds = chipIds.h;
  const synthIds = new Set([...chipIds.l, ...chipIds.m]);
  for (const f of kw) if (node.get(f)[1].startsWith("Synth ")) synthIds.add(f);
  const topIds = byPair.has("Drum Loop\nTop Drum Loop") ? subtree(byPair.get("Drum Loop\nTop Drum Loop")) : new Set();
  const keyNote = new Map(), keyMode = new Map();
  for (const f of kw) {
    if (parentName(f) !== "Key") continue;
    const n = node.get(f)[1];
    if (n === "Major" || n === "Minor") keyMode.set(f, n === "Major" ? "M" : "m");
    else keyNote.set(f, n.split("\u266f").join("#"));
  }
  const tags = new Map();
  for (const r of db.prepare("select file_id, keyw_id from keywords").iterate()) {
    if (!tags.has(r.file_id)) tags.set(r.file_id, []);
    tags.get(r.file_id).push(r.keyw_id);
  }
  db.close();
  const pathOf = fid => {
    const parts = [];
    while (node.has(fid)) { const [p, name] = node.get(fid); parts.push(name.replace(/[\/\\]+$/, "")); fid = p; }
    return norm(parts.reverse().join("/"));
  };
  const out = new Map();
  for (const [fid, ks] of tags) {
    const any = set => ks.some(k => set.has(k));
    let codes = letters.filter(l => any(chipIds[l])).join("");
    if (any(synthIds) && !any(loopIds)) codes = (codes + SYNTH).split("").sort().join("");
    const p = pathOf(fid);
    if (any(topIds) || (codes.includes("s") && /top|hat|hh/.test(p.slice(p.lastIndexOf("/") + 1)))) codes += TOP;
    const notes = ks.filter(k => keyNote.has(k)).map(k => keyNote.get(k)).sort();
    const modes = ks.filter(k => keyMode.has(k)).map(k => keyMode.get(k)).sort();
    out.set(p, [codes || "-", (notes[0] || "") + (modes[0] || "")]);
  }
  return [out, path.basename(dbs[dbs.length - 1])];
}

// The folder as Max's file dialog names it -> a real path. On a Mac that is "Macintosh HD:/Users/..."
function realFolder(p) {
  if (!WIN) {
    const m = /^([^\/:]+):(\/.*)$/.exec(p);
    if (m) p = fs.existsSync(m[2]) ? m[2] : "/Volumes/" + m[1] + m[2];
    try { p = fs.realpathSync(p); } catch (e) { }
  }
  return p;
}

const firstLine = f => { try { return fs.readFileSync(f, "utf8").split("\n")[0].split("\0").join("").trim(); } catch (e) { return ""; } };
const readMeta = () => { try { return fs.readFileSync(META, "utf8").split("\n").map(s => s.trim()); } catch (e) { return []; } };

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function scan(root, loud) {
  let tagmap = new Map(), source;
  try { [tagmap, source] = liveTags(); }
  catch (e) { source = "none (" + e.message + ")"; }      // no Live tags: the device matches file names
  let count = 0, skipped = 0, tagged = 0, keyed = 0, bytes = 0, buf = [];
  const tmp = INDEX + "." + process.pid, fd = fs.openSync(tmp, "w");
  const flush = () => { const s = buf.join(""); buf = []; bytes += s.length; fs.writeSync(fd, s, null, "latin1"); };
  const todo = [root];
  while (todo.length) {
    const dir = todo.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }   // no access: skip it
    for (const ent of ents) {
      const full = dir.replace(/[\/\\]+$/, "") + "/" + ent.name;
      if (ent.isDirectory()) { todo.push(full); continue; }
      if (!AUDIO.test(ent.name)) continue;
      const p = fwd(full);
      let line;
      try {
        if (/[\x00-\x1f]/.test(p)) throw new Error();     // a tab or line break in a name would break the columns
        line = enc(p);
      } catch (e) { skipped++; continue; }                // also a name stored with broken characters
      let [codes, key] = tagmap.get(norm(p)) || ["?", ""];
      if (!key) key = nameKey(ent.name.replace(/\.[^.]*$/, ""), /[abcdefgs]/.test(codes));
      if (codes !== "?") tagged++;
      if (key) keyed++;
      buf.push(line + "\t" + codes + "\t" + (key || "-") + "\n");
      if (++count % 2000 === 0) flush();
      if (loud && count % 20000 === 0) await Max.outlet("status", "scanning your samples... " + count);
    }
  }
  flush();
  fs.closeSync(fd);
  for (let tries = 0; ; tries++) {                        // a device may be reading the old index right now
    try { fs.renameSync(tmp, INDEX); break; }
    catch (e) { if (tries >= 20) { try { fs.unlinkSync(tmp); } catch (e2) { } throw e; } await sleep(250); }
  }
  fs.writeFileSync(META, bytes + "\n" + count + "\n" + enc(fwd(root)) + "\n" + tagged + "\n", "latin1");
  console.error("indexed " + count + " samples under " + root + "\n  " + tagged + " carry Live's tags (source: " + source +
    "), " + (count - tagged) + " fall back to file names, " + skipped + " skipped (unreadable name)\n  " + keyed + " have a key");
  return count;
}

// only one device at a time indexes; a lock left behind by a crash expires after 30 minutes
function lock() {
  try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 30 * 60000) fs.unlinkSync(LOCK); } catch (e) { }
  try { fs.closeSync(fs.openSync(LOCK, "wx")); return true; } catch (e) { return false; }
}

(async () => {
  let code = 0;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    for (const n of fs.readdirSync(DATA)) {               // half-written indexes left by a scan that was cut off
      const f = path.join(DATA, n);
      if (n.startsWith(".randomsample.index.") && Date.now() - fs.statSync(f).mtimeMs > 10 * 60000) fs.unlinkSync(f);
    }
    await Max.outlet("data", fwd(DATA));
    const force = argv[0] === "force", meta = readMeta();
    const want = dec(firstLine(WANT)), had = dec(meta[2] || "");
    const root = realFolder(want || had);
    if (!root) { await Max.outlet("needfolder"); return; }
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { await Max.outlet("status", "sample folder not found - choose it again with the ... button"); return; }
    let age = Infinity;
    try { age = (Date.now() - fs.statSync(INDEX).mtimeMs) / 3600000; } catch (e) { }
    if (!(force || age > STALE_H || fwd(root) !== had)) return;
    if (!lock() && !force) return;                        // another device is already at it
    try {
      const loud = age === Infinity || force || fwd(root) !== had;   // a routine refresh stays quiet
      if (loud) await Max.outlet("status", "scanning your samples...");
      await Max.outlet("indexed", await scan(root, loud));
    } finally { try { fs.unlinkSync(LOCK); } catch (e) { } }
  } catch (e) {
    code = 1;
    console.error(e);
    try { await Max.outlet("status", "indexing failed: " + String(e.message || e).slice(0, 80)); } catch (e2) { }
  } finally {
    setTimeout(() => process.exit(code), 200);            // give the last message time to reach Max
  }
})();
