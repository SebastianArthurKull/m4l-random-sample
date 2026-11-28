// First run of a freshly received device on someone else's computer, played through outside Live:
// the two scripts are taken out of the built .amxd files and talk to each other the way the patch wires
// them ([v8.codebox] outlet 6 -> [node.codebox] -> back). The pretend computer has a user called "Müller",
// sample folders with umlauts, an emoji and a %, and a small stand-in for Live's tag database.
// Needs Max's own Node (for node:sqlite). Run:   python build_two.py   and then
//   "<Live>\Resources\Max\resources\packages\Node for Max\source\bin\pc_x64\node\node.exe" check_device.js
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const presets = path.join(os.homedir(), "Documents", "Ableton", "User Library", "Presets");
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

function parts(amxd) {                     // the code boxes and the wiring inside a built device
  const v = fs.readFileSync(amxd), end = 32 + v.readUInt32BE(44);
  const pat = JSON.parse(v.subarray(48, end).toString("utf8").replace(/\0+$/, ""));
  const out = { wires: {} };
  for (const b of pat.patcher.boxes) if (b.box.code) out[b.box.maxclass] = b.box.code;
  for (const l of pat.patcher.lines) out.wires[l.patchline.source.join(">") + ">" + l.patchline.destination[0]] = 1;
  return out;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rs-"));
try {
  const home = path.join(tmp, "M\u00fcller"), pub = path.join(tmp, "Public");
  const root = path.join(home, "S\u00e4mples 100% \u{1F3B5}"), other = path.join(home, "Other");
  const names = ["Drums/Kick \u00e4.wav", "Loops/B\u00f6ss loop 120bpm Am.wav", "Kick plain.wav"];
  for (const n of names) { fs.mkdirSync(path.dirname(path.join(root, n)), { recursive: true }); fs.writeFileSync(path.join(root, n), ""); }
  fs.mkdirSync(other); fs.writeFileSync(path.join(other, "Snare loop 90bpm.wav"), "");
  fs.mkdirSync(pub);

  // stand-in for Live's database: the tag tree the indexer expects, and one sample tagged Drums > Kick
  const dbdir = path.join(home, "AppData", "Local", "Ableton", "Live Database");
  fs.mkdirSync(dbdir, { recursive: true });
  const db = new DatabaseSync(path.join(dbdir, "Live-files-1.db"));
  db.exec("create table files (file_id integer primary key, parent_id, name, file_type); create table keywords (file_id, keyw_id)");
  const ins = db.prepare("insert into files (parent_id, name, file_type) values (?,?,?)");
  const add = (p, n, k) => Number(ins.run(p, n, k).lastInsertRowid);
  const KEYWORD = 1801812343, parents = {}, tag = {};
  for (const m of fs.readFileSync("indexer.js", "utf8").matchAll(/\["([^"]+)", "([^"]+)"\]/g)) {
    if (!(m[1] in parents)) parents[m[1]] = add(0, m[1], KEYWORD);
    tag[m[1] + ">" + m[2]] = add(parents[m[1]], m[2], KEYWORD);
  }
  let fileId = 0;
  for (const part of path.join(root, names[0]).split("\\").join("/").split("/")) fileId = add(fileId, part, 0);
  db.prepare("insert into keywords values (?,?)").run(fileId, tag["Drums>Kick"]);
  db.close();

  // the non-ASCII user folder must send the index to the shared folder instead
  const env = Object.assign({}, process.env, { USERPROFILE: home, HOME: home, PUBLIC: pub,
    LOCALAPPDATA: path.join(home, "AppData", "Local") });

  for (const [file, mode] of [["MIDI Effects/Max MIDI Effect/Random Simpler.amxd", "simpler"],
                              ["Audio Effects/Max Audio Effect/Random Loop.amxd", "loop"]]) {
    const dev = parts(path.join(presets, file)), script = dev["v8.codebox"];
    assert(script === 'var MODE = "' + mode + '";\n' + fs.readFileSync("randomsimpler.js", "utf8"), file + ": embedded script is not randomsimpler.js");
    assert(dev["node.codebox"] === fs.readFileSync("indexer.js", "utf8"), file + ": embedded indexer is not indexer.js");
    for (const w of ["obj-5>6>obj-8", "obj-8>0>obj-5", "obj-5>1>obj-6", "obj-6>0>obj-7", "obj-7>0>obj-5", "obj-5>2>obj-9"])
      assert(dev.wires[w], file + ": missing patch cord " + w);
    const indexer = path.join(tmp, "indexer-" + mode + ".js");
    fs.writeFileSync(indexer, dev["node.codebox"]);
    fs.rmSync(path.join(pub, "RandomSample"), { recursive: true, force: true });   // each device starts from nothing

    // Max, stubbed: the status line and the messages to the indexer are recorded, File works on real files
    const shown = [], starts = [];
    const stubs = {
      outlet: (n, ...a) => { if (n === 2) shown.push(a.join(" ")); if (n === 6) starts.push(a); },
      post: () => {}, messnamed: () => {}, arrayfromargs: a => Array.prototype.slice.call(a),
      LiveAPI: function () { this.id = 1; this.type = "Track"; this.unquotedpath = "x"; this.call = () => {}; this.set = () => {};
        this.get = k => k === "devices" ? ["id", 7] : k === "class_name" ? "OriginalSimpler" : []; },
      File: function (p, how) {
        try { this.fd = fs.openSync(p, how === "write" ? (fs.existsSync(p) ? "r+" : "w") : "r"); this.isopen = true; } catch (e) { this.isopen = false; }
        this.position = 0;
        this.readstring = n => { const b = Buffer.alloc(n); const r = fs.readSync(this.fd, b, 0, n, this.position); this.position += r; return b.toString("latin1", 0, r); };
        this.writestring = s => { this.position += fs.writeSync(this.fd, Buffer.from(s, "latin1"), 0, s.length, this.position); };
        this.close = () => { if (this.isopen) fs.closeSync(this.fd); };
      } };
    // run the embedded script; "js" evaluates an expression inside it, as a message to the object would
    const js = new Function(...Object.keys(stubs), script + "\nreturn function (__x) { return eval(__x); };")(...Object.values(stubs));
    const last = () => shown[shown.length - 1];

    // [node.codebox]: run the embedded indexer for each "script start", pass on what it sends back
    const pump = () => {
      let said = "";
      while (starts.length) {
        const msg = starts.shift();
        assert(msg[0] === "script" && msg[1] === "start", "unexpected message to the indexer: " + msg);
        const r = cp.spawnSync(process.execPath, [indexer, ...msg.slice(2)], { env, encoding: "utf8" });
        assert(r.status === 0, "indexer failed: " + r.stderr);
        for (const line of r.stdout.split("\n").filter(Boolean)) {
          const sp = line.indexOf(" "), name = sp < 0 ? line : line.slice(0, sp);
          assert(js("typeof " + name) === "function", "the script has no handler for '" + name + "'");
          js(name)(...(sp < 0 ? [] : [line.slice(sp + 1)]));
          said += name + " ";
        }
      }
      return said;
    };

    js(mode === "loop" ? "initloop" : "init")();
    assert(last() === js("STARTING"), "before the indexer answers: " + last());
    assert(pump() === "data needfolder ", "first start should report the data folder and ask for a sample folder");
    const data = js("DATA");
    assert(data === pub.split("\\").join("/") + "/RandomSample", "index should live in the shared folder, got " + data);
    assert(last() === js("NOINDEX"), "with no folder chosen: " + last());
    assert(js("pickpath")() === null && last() === js("NOINDEX"), "pressing the button with no index: " + last());

    js("setfolder")(root.split("\\").join("/"));          // what [opendialog fold] sends after the ... button
    assert(/^data status( status)* indexed $/.test(pump()), "choosing a folder should scan it");
    assert(js("count") === 3 && last() === "", "after the scan: " + js("count") + " samples, status '" + last() + "'");
    assert(fs.statSync(js("root")).isDirectory(), "root " + js("root"));
    const seen = new Set();
    for (let i = 0; i < 60; i++) { const p = js("pickpath")(); assert(p && fs.existsSync(p), "picked a file that is not there: " + p); seen.add(p); }
    assert(seen.size === (mode === "loop" ? 1 : 3), "a small folder must still give every sample a turn, got " + seen.size);
    if (mode === "simpler") {
      js("chip")(1);                                      // Kick: by Live's tag for one file, by name for the other
      const kicks = new Set();
      for (let i = 0; i < 60; i++) kicks.add(path.basename(js("pickpath")()));
      assert(kicks.size === 2 && kicks.has("Kick \u00e4.wav") && kicks.has("Kick plain.wav"), "Kick chip picked " + [...kicks]);
      js("chip")(0);
    } else {
      for (let i = 0; i < 20; i++) assert(/loop/.test(js("pickpath")()), "loop device picked a one-shot");
    }

    js(mode === "loop" ? "initloop" : "init")();          // reopening the device: index is fresh, nothing to do
    assert(pump() === "data " && last() === "" && js("count") === 3, "reopening should just find the index");

    js("setfolder")(other.split("\\").join("/"));         // a shorter path over the old one, and a new scan
    assert(/indexed $/.test(pump()) && js("count") === 1, "second folder: " + js("count") + " samples");
    assert(path.basename(js("pickpath")()) === "Snare loop 90bpm.wav", "second folder pick");
    console.log("ok   " + path.basename(file) + ": first run, special characters, Live tag, reopen, change of folder");
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
