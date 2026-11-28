// randomsimpler.js - shared by the Random Simpler, Random Seq and Random Loop devices (Live 12.4+)
// build_two.py embeds this file in each device's [v8.codebox], so a device is one file with nothing beside it.
// outlet 1: bang to [opendialog fold]  2: status line  4: step squares  5: menu (history / grooves)
// outlet 6: to [node.codebox] (indexer.js), which builds the sample index and answers with "data <folder>"
autowatch = 0;     // no silent reloads: they reset switches while the buttons stayed lit
inlets = 1;
outlets = 7;

// Max JS cannot ask the computer where the user's folder is; the indexer can, and tells us (see data()).
var DATA = null;
var INDEX = null;   // one sample path per line, built by indexer.js
var META = null;    // index bytes, sample count, root folder
var WANT = null;    // folder chosen with the ... button
var NOINDEX = "choose your sample folder with the ... button";
var STARTING = "starting the indexer...";
var note = "";      // what the indexer last said (progress, or a problem)

// ---- messages from the indexer ----
function data(p) {                 // where the index lives on this computer
  DATA = String(p);
  INDEX = DATA + "/.randomsample.index";
  META = DATA + "/.randomsample.meta";
  WANT = DATA + "/.randomsample.folder";
  readmeta();
  ready();
}
function needfolder() { note = ""; ready(); }
function status() { note = arrayfromargs(arguments).join(" "); outlet(2, note); }   // progress, or a problem
function indexed() {               // a new index is in place
  note = ""; size = 0; pool = null;
  readmeta();
  ready();
}
function startindexer(how) {
  if (how) outlet(6, "script", "start", how); else outlet(6, "script", "start");
}

// the status line when nothing is going on
function ready() {
  if (mode === "simpler" && !simplerDevice()) { outlet(2, "!! add a Simpler after this device"); return; }
  outlet(2, !DATA ? STARTING : size ? "" : (note || NOINDEX));
}

var size = 0, count = 0, root = null;
var cur = null;
var filt = null;      // text from the search field
var pool = null;      // every match of a rare filter, found by one pass over the index
var poolfor = null;
var hist = [];        // picked samples, newest last
var hpos = -1;

function readmeta() {
  if (!META) return;
  var f = new File(META, "read");
  if (!f.isopen) return;
  var l = String(f.readstring(2000)).split("\n");
  f.close();
  size = Number(trim(l[0])) || 0;
  count = Number(trim(l[1])) || 0;
  root = dec(trim(l[2] || "")) || null;
}

// reindex.py writes every character outside plain ASCII as %XX, so the files read here stay ASCII
// whatever the Windows user or the sample folders are called. dec undoes that, enc does the same.
function dec(s) {
  if (s.indexOf("%") < 0) return s;
  try { return decodeURIComponent(s); } catch (e) { return s; }
}
function enc(s) {
  return s.replace(/[\ud800-\udbff][\udc00-\udfff]|[^\x20-\x7e]|%/g, encodeURIComponent);
}

// sequencer device: no Simpler to check, just fill the groove menu
function initseq() {
  groovelist();
  outlet(2, "");
}

function init() {
  histmenu();
  showchips();
  showkeys();
  ready();
  startindexer();
}

function clearfilter() { filt = null; pool = null; outlet(2, ""); }

function filter() {
  var words = arrayfromargs(arguments);
  if (words.length && words[0] === "text") words.shift();   // textedit prefixes its output with "text"
  filt = trim(words.join(" "));
  if (!filt.length) filt = null;
  pool = null;
  outlet(2, "");
}

// category chips, guessed from file and folder names (Live's own tags are not readable from Max)
var TAGS = [null,
  // drums
  "kick|kik|bassdrum|bass drum|[_ /-]bd[_ 0-9-]",
  "snare|snr|rimshot|[_ /-]sd[_ 0-9-]",
  "clap|clp",
  "hihat|hi-hat|hi hat|hat|[_ /-]hh",
  "cymbal|crash|ride|china|splash",
  "[_ /-]tom",
  "perc|conga|bongo|shaker|tamb|cowbell|clave",
  "loop|bpm|[0-9] ?bar",
  // instruments
  "bass(?! ?drum)|[_ /-]sub[_ /0-9-]",
  "keys|piano|rhodes|wurli|organ(?!ic)|clav",
  "string|violin|cello|viola|orchestra",
  "[_ /-]pad|atmo|ambient|drone|texture",
  "lead|pluck|stab",
  "synth|[_ -][A-G]#?[0-8](?=[_ .-])",
  "guitar|gtr",
  "brass|horn|trumpet|sax|trombone",
  "vocal|vox|voice|acapella|choir",
  "[_ /-]fx|riser|sweep|impact|noise|uplifter|downlifter"];
var tag = 0;                       // active chip, 0 = Any

// one button per chip -> message "chip <n>". exactly one is lit, and it is the only filter
function chip(n) {
  n = Number(n);
  tag = (n > 0 && n < TAGS.length) ? n : 0;
  pool = null;
  showchips();
  outlet(2, "");
}

// outlet 0 -> [route 0 1 2 ...] -> each button: "set" lights it without firing it
function showchips() {
  for (var k = 0; k < TAGS.length; k++) outlet(0, k, "set", k === tag ? 1 : 0);
}

var TAB = String.fromCharCode(9);
function pathof(line) { var t = line.indexOf(TAB); return t < 0 ? line : line.slice(0, t); }
function codesof(line) { var parts = line.split(TAB); return parts.length > 1 ? parts[1] : "?"; }

// ---- key filter: one note and/or Major/Minor. the key is the index line's third column ----
var KEYNAMES = ["", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#"];
var knote = 0, kmode = 0;          // note 1..12 (0 = any); mode 1 = major, 2 = minor (0 = either)
var keyedOnly = 0;                 // KEYED switch: skip everything without a known key note

function keyed(v) { keyedOnly = Number(v) ? 1 : 0; pool = null; outlet(2, ""); }

// buttons 0 = Any, 1..12 = notes, 13 = Maj, 14 = Min. pressing the lit one again releases it
function setkey(n) {
  n = Number(n);
  if (n <= 0) { knote = 0; kmode = 0; }
  else if (n <= 12) knote = (knote === n) ? 0 : n;
  else kmode = (kmode === n - 12) ? 0 : n - 12;
  pool = null;
  showkeys();
  outlet(2, "");
}

function showkeys() {              // outlet 3 -> [route 0 1 2 ...] -> each key button
  outlet(3, 0, "set", (!knote && !kmode) ? 1 : 0);
  for (var k = 1; k <= 12; k++) outlet(3, k, "set", k === knote ? 1 : 0);
  outlet(3, 13, "set", kmode === 1 ? 1 : 0);
  outlet(3, 14, "set", kmode === 2 ? 1 : 0);
}

function keyok(line) {
  if (!knote && !kmode && !keyedOnly) return true;
  var parts = line.split(TAB), k = parts.length > 2 ? parts[2] : "-";
  if (k === "-") return false;
  var last = k.charAt(k.length - 1);
  var md = (last === "m" || last === "M") ? last : "";
  var nt = md ? k.slice(0, k.length - 1) : k;
  if (keyedOnly && !nt.length) return false;         // "minor" alone is not enough to tune by
  if (knote && nt !== KEYNAMES[knote]) return false;
  if (kmode === 1 && md !== "M") return false;
  if (kmode === 2 && md !== "m") return false;
  return true;
}

// chip AND search text, tested against one index line.
// chip: Live's own tag for the sample when it has one, the file-name pattern (TAGS) when it has none.
// text: one word, several words (any of them), or a regex; the whole path is matched.
function matcher() {
  var letter = tag ? String.fromCharCode(96 + tag) : null;     // chip 1 = "a", as written by reindex.py
  var tre = tag ? new RegExp(TAGS[tag], "i") : null;
  var lre = new RegExp(LOOPNAME, "i"), cre = ltag ? new RegExp(LOOPS[ltag][2], "i") : null;
  var re = null, low = null;
  if (filt) {
    var parts = filt.split(" "), words = [];
    for (var i = 0; i < parts.length; i++) if (parts[i].length) words.push(parts[i]);
    try { re = new RegExp(words.join("|"), "i"); } catch (e) { re = null; }
    low = filt.toLowerCase();
  }
  return function (line) {
    if (!keyok(line)) return false;
    var p = pathof(line);
    if (mode === "loop" && !loopok(codesof(line), p.slice(root ? root.length : 0), lre, cre)) return false;
    if (tag) {
      var codes = codesof(line);
      if (codes.charAt(0) === "?") {                              // untagged: fall back to the name
        if (!tre.test(p.slice(root ? root.length : 0))) return false;
      } else if (codes.indexOf(letter) < 0) return false;
    }
    if (!filt) return true;
    return re ? re.test(p) : p.toLowerCase().indexOf(low) >= 0;
  };
}

// jump to a random byte of the index and take the next whole line
function randline(f) {
  for (var t = 0; t < 4; t++) {
    f.position = Math.floor(Math.random() * Math.max(1, size - 700));
    var parts = String(f.readstring(700)).split("\n");
    if (parts.length >= 3) {
      var l = dec(trim(parts[1]));
      if (l.length) return l;
    }
  }
  return null;
}

// read the whole index once and keep every match
function sweep(f, ok) {
  var out = [], carry = "", guard = Math.ceil(size / 32000) + 10;
  f.position = 0;
  while (guard-- > 0 && out.length < 20000) {      // ponytail: 20000 matches is plenty to pick from
    var chunk = f.readstring(32000);
    if (!chunk || !chunk.length) break;
    var lines = (carry + chunk).split("\n");
    carry = lines.pop();
    for (var i = 0; i < lines.length; i++) { var l = dec(lines[i]); if (ok(l)) out.push(trim(l)); }
  }
  carry = dec(carry);
  if (carry.length && ok(carry)) out.push(trim(carry));
  return out;
}

function pickpath() {
  if (!INDEX) { outlet(2, STARTING); startindexer(); return null; }   // it has not answered yet: ask again
  if (!size) readmeta();
  var f = new File(INDEX, "read");
  if (!f.isopen || !size) { if (f.isopen) f.close(); outlet(2, note || NOINDEX); return null; }
  // random jumps suit a big index; in a small one they keep landing on the same few lines (or on none),
  // so a small index is read whole and picked from evenly
  var big = size > 200000;
  if (big && !filt && !tag && !knote && !kmode && !keyedOnly && mode !== "loop") { var any = randline(f); f.close(); return any ? take(any) : null; }
  var key = (filt || "") + "#" + tag + "#" + mode + ltag + "#" + knote + "." + kmode + "." + keyedOnly;
  var ok = matcher();
  if (!(pool && poolfor === key)) {
    for (var i = 0; big && i < 300; i++) {         // common words turn up within a few tries
      var l = randline(f);
      if (l && ok(l)) { f.close(); return take(l); }
    }
    pool = sweep(f, ok);                           // rare word: one full pass, then remembered
    poolfor = key;
  }
  f.close();
  if (!pool.length) { outlet(2, "no match"); return null; }
  return take(pool[Math.floor(Math.random() * pool.length)]);
}

function random() {
  var p = pickpath();
  if (!p) return;
  if (p === cur) { var q = pickpath(); if (q) p = q; }   // avoid an immediate repeat
  cur = p;
  hist.push(cur);
  if (hist.length > 20) hist.shift();
  hpos = hist.length - 1;
  histmenu();
  load(cur);
}
function bang() { random(); }

function histmenu() {
  outlet(5, "clear");
  if (!hist.length) { outlet(5, "append", "no sample yet"); return; }
  for (var i = hist.length - 1; i >= 0; i--) outlet(5, "append", hist[i].split("/").pop());
  outlet(5, "set", hist.length - 1 - hpos);      // "set" moves the menu without firing it
}

// [umenu] -> [prepend histpick] -> here
function histpick(i) {
  var idx = hist.length - 1 - Number(i);
  if (idx < 0 || idx >= hist.length) return;
  hpos = idx;
  cur = hist[idx];
  load(cur);
}

// the arrows either side of the name: older / newer
function back() { stepto(hpos - 1); }
function fwd()  { stepto(hpos + 1); }

function stepto(n) {
  if (n < 0 || n >= hist.length) return;
  hpos = n;
  cur = hist[hpos];
  load(cur);
  outlet(5, "set", hist.length - 1 - hpos);
}

function load(path) {
  if (mode === "loop") { loadloop(path); return; }
  var d = simplerDevice();
  if (!d) { outlet(2, "no Simpler on this track"); return; }
  if (Number(d.get("multi_sample_mode")) > 0) { outlet(2, "Simpler is in multi-sample mode"); return; }
  var want = path.split("/").pop().toLowerCase();
  d.call("replace_sample", path);
  if (loaded(d, want)) { outlet(2, ""); return; }
  d.call("replace_sample", path.replace(/\//g, "\\"));   // some builds want native separators
  if (loaded(d, want)) { outlet(2, ""); return; }
  outlet(2, "load failed - needs Live 12.4+");
}

function loaded(d, want) {
  return samplepath(d).toLowerCase().indexOf(want) >= 0;
}

function samplepath(d) {
  var s = ids(d.get("sample"));
  if (!s.length) return "";
  return String(new LiveAPI("id " + s[0]).get("file_path"));
}

function simplerDevice() {
  var chain = new LiveAPI("this_device canonical_parent");
  var devs = ids(chain.get("devices"));
  for (var i = 0; i < devs.length; i++) {
    var d = new LiveAPI("id " + devs[i]);
    if (String(d.get("class_name")) === "OriginalSimpler") return d;
  }
  return null;
}

function ids(raw) {                   // ["id", 5, "id", 6] -> [5, 6]
  var out = [];
  if (!raw) return out;
  for (var i = 0; i < raw.length; i++) if (raw[i] != "id") out.push(raw[i]);
  return out;
}

// ---- Random Loop device: same picker, but only loops, dropped into an audio clip slot ----
// which device this is is fixed in the code itself, so it survives a reload. An init message alone did not.
// build_two.py writes "var MODE = ..." above this file when it embeds it; [js randomsimpler.js loop] works too.
var mode = (typeof MODE === "string") ? MODE
         : (typeof jsarguments !== "undefined" && jsarguments.length > 1 && jsarguments[1] === "loop") ? "loop" : "simpler";
var ltag = 0;
var LOOPNAME = "loop|bpm|[0-9] ?bar";          // name fallback for "is a loop"
// per chip: [Live codes, any of] [codes that rule it out] [name fallback]
var LOOPS = [null,
  ["s", "", "drum|beat|break"],                 // Drums
  ["t", "", "top|hat"],                         // Tops
  ["g", "", "perc|conga|shaker|bongo"],         // Perc
  ["i", "", "bass"],                            // Bass
  ["jklmop", "s", "synth|chord|melod|arp|lead|riff|guitar|piano"],   // Music: any pitched loop, no drums
  ["l", "", "pad|atmo|drone"],                  // Pad
  ["j", "", "keys|piano|rhodes|organ"],         // Keys
  ["q", "", "vox|vocal|voice"],                 // Vox
  ["r", "", "fx|riser|sweep|noise"]];           // FX

function initloop() {
  mode = "loop";
  histmenu();
  showkeys();
  groovelist(4);
  ready();
  startindexer();
}

function setloop(i) {              // chip row -> [prepend setloop]
  ltag = Math.max(0, Math.min(LOOPS.length - 1, Number(i)));
  pool = null;
  outlet(2, "");
}

function hasany(codes, letters) {
  for (var k = 0; k < letters.length; k++) if (codes.indexOf(letters.charAt(k)) >= 0) return true;
  return false;
}

// is this index line a loop of the chosen kind? Live's tags when present, the name when not
function loopok(codes, rel, lre, cre) {
  if (codes.charAt(0) === "?") return lre.test(rel) && (!cre || cre.test(rel));
  if (codes.indexOf("h") < 0) return false;
  if (!ltag) return true;
  return hasany(codes, LOOPS[ltag][0]) && !hasany(codes, LOOPS[ltag][1]);
}

// the slot on this device's own track in the selected scene; else whatever slot is highlighted
function loopslot() {
  var tr = new LiveAPI("this_device canonical_parent");
  var sel = new LiveAPI("live_set view selected_scene");
  var scenes = ids(new LiveAPI("live_set").get("scenes"));
  for (var n = 0; n < scenes.length; n++)
    if (Number(scenes[n]) === Number(sel.id) && String(tr.type) === "Track")
      return new LiveAPI(tr.unquotedpath + " clip_slots " + n);
  return new LiveAPI("live_set view highlighted_clip_slot");
}

function loadloop(path) {
  var slot = loopslot();
  if (!slot || !slot.id || slot.id == 0) { outlet(2, "select a scene first"); return; }
  var had = Number(slot.get("has_clip")) > 0;
  var playing = had && Number(slot.get("is_playing")) > 0;
  if (had) slot.call("delete_clip");
  slot.call("create_audio_clip", path);
  if (Number(slot.get("has_clip")) === 0) slot.call("create_audio_clip", path.split("/").join(String.fromCharCode(92)));
  if (Number(slot.get("has_clip")) === 0) { outlet(2, "could not add the loop - needs an audio track"); return; }
  var clip = new LiveAPI(slot.unquotedpath + " clip");
  clip.set("warping", 1);
  clip.set("looping", 1);
  if (playing) slot.call("fire");               // keep it running if the old loop was
  if (quantOn) clip.call("quantize", GRID_16, 1.0);
  if (grooveId) clip.set("groove", "id", grooveId);
  outlet(2, "");
  if (tuneOn) retune();
}

// ---- tune to song: transpose the loop from its own key to the Live Set's scale ----
var NOTENUM = { "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11 };
var NOTENAME = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var tuneOn = 0, tuneDown = 0;
var keyby = {};                    // path -> key column of the index, for everything picked this session

function take(line) {              // remember the key, hand back the path
  var parts = line.split(TAB), p = parts[0];
  keyby[p] = parts.length > 2 ? parts[2] : "-";
  return p;
}

function tune(v) { tuneOn = Number(v) ? 1 : 0; retune(); }          // TUNE switch
function tunedir(v) { tuneDown = Number(v) ? 1 : 0; retune(); }     // UP / DOWN switch

// the Set's scale from Live's control bar: [root 0..11, "m" or "M"]
function songkey() {
  var ls = new LiveAPI("live_set");
  var root = Number(ls.get("root_note")) || 0;
  var iv = ls.get("scale_intervals"), minor = false, major = false;
  for (var i = 0; iv && i < iv.length; i++) { if (Number(iv[i]) === 3) minor = true; if (Number(iv[i]) === 4) major = true; }
  if (!minor && !major) minor = String(ls.get("scale_name")).toLowerCase().indexOf("minor") >= 0;
  return [root, (minor && !major) ? "m" : "M"];
}

// semitones to move a loop in key k so it sits in the song's key; null when k has no note
function semis(k, song) {
  if (!k || k === "-") return null;
  var last = k.charAt(k.length - 1);
  var md = (last === "m" || last === "M") ? last : "";
  var from = NOTENUM[md ? k.slice(0, k.length - 1) : k];
  if (from === undefined) return null;
  // different mode: go through the relative key (C major = A minor), so no notes clash
  if (md && md !== song[1]) from += (md === "M") ? -3 : 3;
  var d = (((song[0] - from) % 12) + 12) % 12;       // 0..11 = the way up
  if (tuneDown && d) d -= 12;                        // same key, reached going down
  return d;
}

// apply to the loop that is in the slot now
function retune() {
  if (mode !== "loop" || !cur) return;
  var slot = loopslot();
  if (!slot || !slot.id || slot.id == 0 || Number(slot.get("has_clip")) === 0) return;
  var clip = new LiveAPI(slot.unquotedpath + " clip");
  if (!tuneOn) { clip.set("pitch_coarse", 0); outlet(2, ""); return; }
  var song = songkey(), d = semis(keyby[cur], song);
  if (d === null) { clip.set("pitch_coarse", 0); outlet(2, "no key known for this loop - left as it is"); return; }
  clip.set("pitch_coarse", d);
  outlet(2, keyby[cur].replace("M", " maj").replace(/m$/, " min") + "  to  " + NOTENAME[song[0]] +
            (song[1] === "m" ? " min" : " maj") + "   " + (d > 0 ? "+" : "") + d + " st");
}

function folder() { outlet(1, "bang"); }

// the ... button: remember the folder and have the indexer scan it now.
// Choosing the same folder again is how to rescan by hand.
function setfolder(p) {
  if (!WANT) { outlet(2, STARTING); startindexer(); return; }
  var f = new File(WANT, "write");
  if (!f.isopen) { outlet(2, "cannot save folder choice"); return; }
  // File overwrites in place, so a shorter path would keep the old one's tail: end it with a line break,
  // the indexer reads the first line only
  try { f.writestring(enc(String(p)) + "\n"); } catch (e) { f.close(); outlet(2, "cannot save folder choice"); return; }
  f.close();
  note = "";
  outlet(2, "scanning your samples...");
  startindexer("force");
}

function trim(s) {
  var t = String(s).split(String.fromCharCode(0)).join("");
  return t.replace(/^\s+|\s+$/g, "");
}

// ---- clip generators: write 1 bar into the selected clip slot ----
var PITCH = 60;
var rndvel = 0;                    // the "rnd vel" switch
var legatoOn = 0;                  // the "legato" switch
var grooves = [];                  // groove ids, in menu order
var grooveId = 0;                  // 0 = leave the clip's groove alone
var swingAmt = 0;

// fill the menu from Live's Groove Pool
// fill a menu from Live's Groove Pool. the sequencer's menu hangs on outlet 5, the loop device's on 4
function groovelist(out) {
  if (out === undefined) out = 5;
  grooves = [];
  outlet(out, "clear");
  outlet(out, "append", "no groove");
  var pool = new LiveAPI("live_set groove_pool");
  var gs = ids(pool.get("grooves"));
  for (var i = 0; i < gs.length; i++) {
    var g = new LiveAPI("id " + gs[i]);
    grooves.push(gs[i]);
    outlet(out, "append", String(g.get("name")));
  }
}

function groove(i) {               // [umenu] -> [prepend groove] -> here
  i = Number(i);
  grooveId = (i > 0 && i <= grooves.length) ? grooves[i - 1] : 0;
  // apply straight away to the clip that is there: this track's loop, or the selected MIDI clip
  var slot = (mode === "loop") ? loopslot() : new LiveAPI("live_set view highlighted_clip_slot");
  if (!slot || !slot.id || slot.id == 0 || Number(slot.get("has_clip")) === 0) return;
  if (!grooveId) { outlet(2, "Live cannot remove a groove from here - clear it in the clip"); return; }
  new LiveAPI(slot.unquotedpath + " clip").set("groove", "id", grooveId);
  outlet(2, "");
}

// ---- Random Loop: quantise the audio to 1/16 ----
var quantOn = 0;
var GRID_16 = 5;                   // Live's quantisation grid number for 1/16

function quant(v) {                // QUANT switch; turning it on also fixes the loop that is there
  quantOn = Number(v) ? 1 : 0;
  if (!quantOn || mode !== "loop") return;
  var slot = loopslot();
  if (!slot || !slot.id || slot.id == 0 || Number(slot.get("has_clip")) === 0) return;
  new LiveAPI(slot.unquotedpath + " clip").call("quantize", GRID_16, 1.0);
}

function swing(v) {                // [live.dial] -> [prepend swing] -> here
  swingAmt = Math.max(0, Math.min(100, Number(v))) / 100;
}

// push every offbeat 16th later; 100% = a third of a 16th, which is the triplet feel
function sway(notes) {
  for (var i = 0; i < notes.length; i++) {
    var st = Math.round(notes[i][1] / 0.25);
    if (st % 2 === 1) notes[i][1] += swingAmt * 0.0833;
  }
  return notes;
}

function legato(v) {
  legatoOn = (v === undefined) ? (legatoOn ? 0 : 1) : (Number(v) ? 1 : 0);
}

// stretch every note to the start of the next one
function fill(notes, len) {
  notes.sort(function (a, b) { return a[1] - b[1]; });
  for (var i = 0; i < notes.length; i++) {
    var end = (i + 1 < notes.length) ? notes[i + 1][1] : len;
    notes[i][2] = Math.max(0.03, end - notes[i][1]);
  }
  return notes;
}

function randvel(v) {              // toggle value, or a bare click
  rndvel = (v === undefined) ? (rndvel ? 0 : 1) : (Number(v) ? 1 : 0);
}

function vel(base, spread) {
  if (!rndvel) return base;
  var v = base + Math.round((Math.random() - 0.5) * 2 * spread);
  return Math.max(1, Math.min(127, v));
}

var steps = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];   // what the grid shows           // ponytail: one Simpler = one sample, so everything plays at C3

function kick() {                                   // four on the floor
  var n = [];
  for (var t = 0; t < 4; t++) n.push([PITCH, t, 0.25, vel(t % 2 ? 96 : 112, 10)]);
  showgrid(n);
  writeclip(4, n, "kick");
}

function hats() {                                   // offbeat: the & of every beat
  var n = [];
  for (var t = 0; t < 4; t++) n.push([PITCH, t + 0.5, 0.25, vel(96, 10)]);
  showgrid(n);
  writeclip(4, n, "hats");
}

function perc() {                                   // random 16th pattern
  var n = [], used = {}, hits = 5 + Math.floor(Math.random() * 5);
  while (n.length < hits) {
    var i = Math.floor(Math.random() * 16);
    if (used[i]) continue;
    used[i] = 1;
    n.push([PITCH, i * 0.25, 0.125, vel(95, 25)]);
  }
  showgrid(n);
  writeclip(4, n, "perc");
}


// ---- step grid ----
// one [live.toggle] per step -> message "cell <i> $1" -> here
function cell(i, v) {
  i = Number(i);
  if (i < 0 || i > 15) return;
  steps[i] = Number(v) ? 1 : 0;
  liveedit(i, steps[i]);
}

// add or remove one note in the clip that is already there - no stop, no reload
function liveedit(i, on) {
  var slot = new LiveAPI("live_set view highlighted_clip_slot");
  if (!slot || !slot.id || slot.id == 0) { outlet(2, "select a clip slot"); return; }
  if (Number(slot.get("has_clip")) === 0) {
    if (!on) return;
    slot.call("create_clip", 4);
  }
  var clip = new LiveAPI("live_set view highlighted_clip_slot clip");
  if (!clip.id || clip.id == 0) return;
  var t = i * 0.25 + (i % 2 === 1 ? swingAmt * 0.0833 : 0);
  if (on) {
    clip.call("set_notes");
    clip.call("notes", 1);
    clip.call("note", PITCH, t, legatoOn ? 0.25 : 0.125, vel(i % 4 === 0 ? 112 : 92, 16), 0);
    clip.call("done");
  } else {
    clip.call("remove_notes_extended", PITCH, 1, i * 0.25 - 0.02, 0.2);
  }
}

// mirror a generated pattern back into the grid
function showgrid(notes) {
  for (var i = 0; i < 16; i++) steps[i] = 0;
  for (var j = 0; j < notes.length; j++) {
    var i = Math.round(notes[j][1] / 0.25);
    if (i >= 0 && i < 16) steps[i] = 1;
  }
  for (var k = 0; k < 16; k++) messnamed("step" + k, steps[k]);
}

function writeclip(len, notes, label) {
  if (swingAmt > 0) notes = sway(notes);
  if (legatoOn) notes = fill(notes, len);
  var slot = new LiveAPI("live_set view highlighted_clip_slot");
  if (!slot || !slot.id || slot.id == 0) { outlet(2, "select a clip slot first"); return; }
  if (Number(slot.get("has_clip")) === 0) slot.call("create_clip", len);
  var clip = new LiveAPI("live_set view highlighted_clip_slot clip");
  if (!clip.id || clip.id == 0) { outlet(2, "could not create clip"); return; }
  clip.call("remove_notes_extended", 0, 128, 0, len);     // wipe notes, keep the clip playing
  clip.call("set_notes");
  clip.call("notes", notes.length);
  for (var i = 0; i < notes.length; i++) {
    var n = notes[i];
    clip.call("note", n[0], n[1], n[2], n[3], 0);
  }
  clip.call("done");
  if (grooveId) clip.set("groove", "id", grooveId);
  outlet(2, label + ": " + notes.length + " notes");
}

// the check: send 'test' and read the Max console
function test() {
  readmeta();
  var f = new File(INDEX || "", "read"), sample = f.isopen ? randline(f) : null;
  if (f.isopen) f.close();
  var d = simplerDevice();
  post("randomsimpler: " + count + " samples, " + size + " bytes, root=" + root + ", data=" + DATA + "\n");
  post("  random line: " + sample + "\n");
  post("  simpler=" + (d ? "yes" : "NO") + " sample=" + (d ? samplepath(d) : "-") + "\n");
}

