// Transposition maths for "tune to song", run outside Max. Live itself is stubbed, so this checks
// the semitone arithmetic and what gets written to the clip, not Live's behaviour.
const fs = require("fs");
const src = fs.readFileSync("randomsimpler.js", "utf8").replace(/^(autowatch|inlets|outlets).*$/mg, "");
let status = "", pitch = null, songRoot = 0, songIntervals = [0, 2, 3, 5, 7, 8, 10];
global.outlet = (...a) => { if (a[0] === 2) status = a[1]; }; global.post = () => {}; global.messnamed = () => {};
global.arrayfromargs = a => Array.prototype.slice.call(a);
global.LiveAPI = function (path) {
  this.id = 1; this.type = "Track"; this.unquotedpath = String(path);
  this.get = k => k === "root_note" ? [songRoot] : k === "scale_intervals" ? songIntervals
              : k === "has_clip" ? [1] : k === "scenes" ? ["id", 1] : k === "scale_name" ? ["Minor"] : [0];
  this.call = () => {}; this.set = (k, v) => { if (k === "pitch_coarse") pitch = v; };
};
global.File = function () { this.isopen = false; this.close = () => {}; };
global.jsarguments = ["randomsimpler.js"];
(0, eval)(src);

const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const N = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
function run(loopKey, songNote, songScale, down) {
  songRoot = N[songNote]; songIntervals = songScale; pitch = null;
  mode = "loop"; cur = "x"; keyby.x = loopKey; tuneOn = 1; tuneDown = down ? 1 : 0;
  retune();
  return pitch;
}
const cases = [
  // loop,  song,        dir,   semitones, why
  ["Am",  "A",  MINOR, false,  0, "same key: untouched"],
  ["Fm",  "A#", MINOR, false,  5, "minor to minor: plain root difference, up"],
  ["Fm",  "A#", MINOR, true,  -7, "same, going down instead"],
  ["CM",  "A",  MINOR, false,  0, "C major is A minor's relative: nothing to do"],
  ["CM",  "C",  MINOR, false,  3, "C major into C minor: +3 (your '3')"],
  ["CM",  "C",  MINOR, true,  -9, "C major into C minor, down: -9 (your '9')"],
  ["Am",  "C",  MAJOR, false,  0, "A minor into C major: relative, nothing to do"],
  ["Am",  "A",  MAJOR, false,  9, "A minor into A major: +9"],
  ["Am",  "A",  MAJOR, true,  -3, "A minor into A major, down: -3"],
  ["G",   "A#", MINOR, false,  3, "mode unknown: treated as the song's mode, root difference only"],
  ["-",   "A#", MINOR, false,  0, "no key: left at 0 and says so"],
];
for (const [k, note, scale, down, want, why] of cases) {
  const got = run(k, note, scale, down);
  if (got !== want) throw new Error(why + ": expected " + want + ", got " + got);
  console.log(String(got).padStart(3), " ", why, k === "-" ? "| status: " + status : "");
}
// musical sanity: after transposing, the loop's notes must all lie inside the song's scale
for (const [k] of cases.filter(c => c[0].length > 1 && c[0] !== "-")) for (const note of Object.keys(N)) for (const scale of [MINOR, MAJOR]) for (const down of [false, true]) {
  const d = run(k, note, scale, down);
  const loopScale = k.slice(-1) === "M" ? MAJOR : MINOR, loopRoot = N[k.slice(0, -1)];
  const moved = loopScale.map(i => (((loopRoot + i + d) % 12) + 12) % 12).sort((a, b) => a - b);
  const song = scale.map(i => (N[note] + i) % 12).sort((a, b) => a - b);
  if (String(moved) !== String(song)) throw new Error(k + " into " + note + " scale mismatch at " + d);
  if (down ? d > 0 : d < 0) throw new Error("direction wrong for " + k + " -> " + note);
}
console.log("every key x every song key x up/down: transposed notes land exactly on the song's scale");
tuneOn = 0; retune(); if (pitch !== 0) throw new Error("switching TUNE off must reset the pitch");
console.log("TUNE off puts the clip back to 0");
