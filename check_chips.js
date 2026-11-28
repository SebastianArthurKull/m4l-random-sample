// Random Simpler chips, run outside Max against the real index with Max's objects stubbed.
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

const codes = {};
for (const l of fs.readFileSync(INDEX, "latin1").split("\n")) { const t = l.indexOf("\t"); if (t > 0) codes[dec(l.slice(0, t))] = l.slice(t + 1); }
const lit = () => { const on = {}; for (const m of sent) if (m[0] === 0 && m[2] === "set") on[m[1]] = m[3]; return Object.keys(on).filter(k => on[k] === 1).map(Number); };

if (TAGS.length !== 19) throw new Error("expected 19 chips incl. Any, got " + TAGS.length);
for (let n = 0; n < 19; n++) {
  sent.length = 0;
  chip(n);
  const on = lit();
  if (on.length !== 1 || on[0] !== n) throw new Error("chip " + n + " lit " + JSON.stringify(on));
  for (let i = 0; i < 25; i++) {
    const p = pickpath();
    if (!p || !fs.existsSync(p)) throw new Error("bad pick for chip " + n + ": " + p);
    const c = codes[p];
    if (n && c[0] !== "?" && c.indexOf(String.fromCharCode(96 + n)) < 0) throw new Error("chip " + n + " returned [" + c + "] " + p);
  }
}
console.log("19 chips: each lights only itself, and 25 picks per chip all match Live's tag for it");
