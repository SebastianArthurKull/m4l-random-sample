// Key filter, run outside Max against the real index with Max's objects stubbed.
const fs = require("fs");
const src = fs.readFileSync("randomsimpler.js", "utf8").replace(/^(autowatch|inlets|outlets).*$/mg, "");
const sent = [];
global.outlet = (...a) => sent.push(a); global.post = () => {}; global.messnamed = () => {};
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

const rows = {};
for (const l of fs.readFileSync(INDEX, "latin1").split("\n")) { const f = l.split("\t"); if (f.length === 3) rows[dec(f[0])] = { codes: f[1], key: f[2] }; }
const lit = () => { const on = {}; for (const m of sent) if (m[0] === 3 && m[2] === "set") on[m[1]] = m[3]; return Object.keys(on).filter(k => on[k] === 1).map(Number); };
const pick = () => { const p = pickpath(); if (!p || !rows[p] || !fs.existsSync(p)) throw new Error("bad pick: " + p); return p; };
const split = k => { const last = k.slice(-1); const md = (last === "m" || last === "M") ? last : ""; return [md ? k.slice(0, -1) : k, md]; };

// every note button returns only samples the index says are in that key
for (let n = 1; n <= 12; n++) {
  setkey(0); sent.length = 0; setkey(n);
  if (String(lit()) !== String([n])) throw new Error("button " + n + " lit " + lit());
  const got = [];
  for (let i = 0; i < 20; i++) {
    const p = pick();
    if (split(rows[p].key)[0] !== KEYNAMES[n]) throw new Error(KEYNAMES[n] + " returned key " + rows[p].key + ": " + p);
    if (i < 2) got.push(p.split("/").pop());
  }
  console.log(KEYNAMES[n].padEnd(2), "20/20 in key, e.g.", got.join(" | "));
}
// note + mode combine; pressing a lit button again releases it; Any clears both
setkey(0); setkey(1); setkey(14);                       // A + Min
for (let i = 0; i < 20; i++) { const k = rows[pick()].key; if (k !== "Am") throw new Error("A + Min returned " + k); }
sent.length = 0; setkey(1);                             // release A, Min stays
if (knote !== 0 || kmode !== 2 || String(lit()) !== "14") throw new Error("release failed");
for (let i = 0; i < 20; i++) { const k = rows[pick()].key; if (split(k)[1] !== "m") throw new Error("Min returned " + k); }
sent.length = 0; setkey(0);
if (knote || kmode || String(lit()) !== "0") throw new Error("Any did not clear");
console.log("A + Min -> only Am; releasing A keeps Min; Any clears both");

// combined with a loop chip in the loop device
initloop(); setloop(4); setkey(9);                      // Bass loops in F
const p = pick(); console.log("loop device, Bass + F ->", p.split("/").pop(), "[" + rows[p].codes + " " + rows[p].key + "]");
if (rows[p].codes.indexOf("h") < 0 || split(rows[p].key)[0] !== "F") throw new Error("loop + key mismatch");
