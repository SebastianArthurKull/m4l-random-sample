// Quantise + groove on Random Loop, run outside Max. Live is stubbed: this checks WHICH calls the
// script makes and in what order, not what Live does with them.
const fs = require("fs");
const src = fs.readFileSync("randomsimpler.js", "utf8").replace(/^(autowatch|inlets|outlets).*$/mg, "");
const log = [], out = [];
let hasClip = false;
global.outlet = (...a) => out.push(a); global.post = () => {}; global.messnamed = () => {};
global.arrayfromargs = a => Array.prototype.slice.call(a);
global.LiveAPI = function (path) {
  this.id = 1; this.type = "Track"; this.unquotedpath = String(path);
  this.get = k => k === "has_clip" ? [hasClip ? 1 : 0] : k === "scenes" ? ["id", 1]
              : k === "grooves" ? ["id", 71, "id", 72] : k === "name" ? ["Swing 16ths"] : [0];
  this.call = (...a) => { log.push(a.join(" ")); if (a[0] === "create_audio_clip") hasClip = true; if (a[0] === "delete_clip") hasClip = false; };
  this.set = (...a) => log.push("set " + a.join(" "));
};
global.File = function () { this.isopen = false; this.close = () => {}; };
global.jsarguments = ["randomsimpler.js", "loop"];
(0, eval)(src);
const expect = (cond, why) => { if (!cond) throw new Error(why + "\n  calls: " + log.join(" | ")); console.log("ok  ", why); };

initloop();
const menu = out.filter(m => m[0] === 4).map(m => m.slice(1).join(" "));
expect(String(menu) === "clear,append no groove,append Swing 16ths,append Swing 16ths", "groove menu is filled on its own outlet (4), history menu untouched");
expect(!out.some(m => m[0] === 5 && m[1] === "append" && /Swing/.test(m[2])), "no groove names leak into the history menu");

cur = "C:/x/loop.wav"; loadloop(cur);
expect(!log.some(c => /quantize|groove/.test(c)), "switches off: a loaded loop is neither quantised nor grooved");

log.length = 0; quant(1);
expect(log.join() === "quantize 5 1", "switching 1/16 on quantises the loop that is already there (grid 5 = 1/16, full amount)");

log.length = 0; groove(2);
expect(log.join() === "set groove id 72", "choosing a groove applies it to this track's loop straight away");

log.length = 0; loadloop("C:/x/other.wav");
const order = log.filter(c => /create_audio_clip|warping|quantize|groove/.test(c)).map(c => c.replace(/ C:.*/, ""));
expect(String(order) === "create_audio_clip,set warping 1,quantize 5 1,set groove id 72", "next loop: created, warped, then quantised, then grooved");

log.length = 0; quant(0); groove(0); loadloop("C:/x/third.wav");
expect(!log.some(c => /quantize|set groove/.test(c)), "both off again: the next loop is left alone");
