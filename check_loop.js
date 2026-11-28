// Runs the device script outside Max against the real index, with Max's objects stubbed.
// Checks the loop picker; the Live calls (create_audio_clip etc.) cannot be exercised here.
const fs = require("fs");
const src = fs.readFileSync("randomsimpler.js", "utf8").replace(/^(autowatch|inlets|outlets).*$/mg, "");
global.outlet = () => {}; global.post = () => {}; global.messnamed = () => {};
global.arrayfromargs = a => Array.prototype.slice.call(a);
global.LiveAPI = function () { this.id = 0; this.get = () => []; this.call = () => {}; this.set = () => {}; };
global.File = function (p) {
  try { this.fd = fs.openSync(p, "r"); this.isopen = true; } catch (e) { this.isopen = false; }
  this.position = 0;
  this.readstring = n => { const b = Buffer.alloc(n); const r = fs.readSync(this.fd, b, 0, n, this.position); this.position += r; return b.toString("latin1", 0, r); };
  this.close = () => { if (this.isopen) fs.closeSync(this.fd); };
};
global.jsarguments = ["randomsimpler.js"];
(0, eval)(src);
data(process.env.LOCALAPPDATA.split("\\").join("/") + "/RandomSample");

const codes = {};
for (const l of fs.readFileSync(INDEX, "latin1").split("\n")) { const t = l.indexOf("\t"); if (t > 0) codes[dec(l.slice(0, t))] = l.slice(t + 1); }
const pick = () => { const p = pickpath(); if (!p || !fs.existsSync(p)) throw new Error("bad pick: " + p); return p; };

// 1. the Simpler device must be unaffected: default mode still returns one-shots too
let loops = 0;
for (let i = 0; i < 400; i++) if (codes[pick()].indexOf("h") >= 0) loops++;
if (loops === 0 || loops === 400) throw new Error("simpler mode should mix loops and one-shots, got " + loops + "/400 loops");
console.log("simpler mode: 400 picks ok,", loops, "of them loops (so it is not restricted to loops)");

// 2. loop mode
initloop();
const names = ["Any", "Drums", "Tops", "Perc", "Bass", "Music", "Pad", "Keys", "Vox", "FX"];
for (let t = 0; t < names.length; t++) {
  setloop(t);
  const got = [];
  for (let i = 0; i < 40; i++) {
    const p = pick(), c = codes[p];
    if (c[0] !== "?") {
      if (c.indexOf("h") < 0) throw new Error(names[t] + " returned a non-loop: " + p + " [" + c + "]");
      if (t && !hasany(c, LOOPS[t][0])) throw new Error(names[t] + " returned wrong kind: " + p + " [" + c + "]");
      if (t && hasany(c, LOOPS[t][1])) throw new Error(names[t] + " returned an excluded kind: " + p + " [" + c + "]");
    }
    if (i < 3) got.push(p.split("/").pop());
  }
  console.log(names[t].padEnd(6), "40/40 are loops of that kind per Live, e.g.", got.join(" | "));
}
setloop(1); filter("text", "124");
console.log("Drums + '124' ->", pick().split("/").pop());
