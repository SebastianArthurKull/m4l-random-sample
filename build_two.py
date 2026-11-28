"""Builds the three devices. Each .amxd carries its own code (randomsimpler.js in a [v8.codebox],
indexer.js in a [node.codebox]), so a device is a single file that works on any computer with
Live 12.4+: nothing to install next to it. Also writes dist/Random Sample Devices.zip to send to others."""
import json, struct, time, os, zipfile

YELLOW = [1.0, 0.76, 0.04, 1.0]
M, N, C = "message", "newobj", "comment"
OUTDIR = os.path.join(os.path.expanduser("~"), "Documents", "Ableton", "User Library", "Presets", "MIDI Effects", "Max MIDI Effect")
HERE = os.path.dirname(os.path.abspath(__file__))
BUILT = []

def source(name):
    return open(os.path.join(HERE, name), encoding="utf-8").read()

def toggle_attrs(name):
    """What Ableton's own devices save for an on/off live.text; without it the lit state does not show."""
    return {"parameter_enable": 1, "mode": 1, "texton": name,
            "activebgoncolor": YELLOW, "varname": name.replace(" ", "_").replace("#", "s"),
            "saved_attribute_attributes": {"valueof": {
                "parameter_enum": ["Off", "On"], "parameter_longname": name, "parameter_mmax": 1,
                "parameter_shortname": name, "parameter_type": 2, "parameter_invisible": 2}}}

KEYS = ["Any", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "Maj", "Min"]

def keyrow(p, y):
    """15 toggle buttons; js lights them through outlet 3 and gets 'setkey <n>' back."""
    p.box(58, N, "route " + " ".join(str(n) for n in range(len(KEYS))), [20, 820, 620, 22],
          nout=len(KEYS) + 1, outt=[""] * (len(KEYS) + 1))
    p.wire(5, 3, 58, 0)
    w = 400.0 / len(KEYS)
    for n, name in enumerate(KEYS):
        tg, mg = 600 + n * 2, 601 + n * 2
        attrs = toggle_attrs("key_%d" % n)
        attrs["texton"] = name
        p.box(tg, "live.text", name, [20 + n * 42, 860, 40, 20], [10 + n * w, y, w - 2, 20],
              nout=1, outt=[""], **attrs)
        p.box(mg, M, "setkey %d" % n, [20 + n * 42, 890, 40, 22], nin=2, outt=[""])
        p.wire(tg, 0, mg, 0); p.wire(mg, 0, 5, 0); p.wire(58, n, tg, 0)

class Patch:
    def __init__(self): self.B, self.L, self.nid = [], [], 100
    def box(self, i, cls, text=None, rect=None, pres=None, nin=1, nout=1, outt=None, **kw):
        d = {"id": "obj-%d" % i, "maxclass": cls, "numinlets": nin, "numoutlets": nout,
             "patching_rect": rect}
        if text is not None: d["text"] = text
        if outt is not None: d["outlettype"] = outt
        if pres: d["presentation"] = 1; d["presentation_rect"] = pres
        d.update(kw); self.B.append({"box": d})
    def wire(self, a, ao, b, bi):
        self.L.append({"patchline": {"source": ["obj-%d" % a, ao], "destination": ["obj-%d" % b, bi]}})
    def label(self, i, txt, y):
        self.box(i, C, txt, [500, 40 + i, 60, 18], [10, y, 54, 16], nout=0)
    def button(self, txt, pres, cmd, px, py):
        bt, rt, mg = self.nid, self.nid + 1, self.nid + 2
        self.box(bt, "live.text", txt, [px, py, 62, 22], pres, nout=1, outt=[""], parameter_enable=0,
                 mode=0)
        self.box(rt, N, "route bang 1", [px, py + 35, 100, 22], nin=1, nout=3, outt=["", "", ""])
        self.box(mg, M, cmd, [px, py + 70, 62, 22], nin=2, outt=[""])
        self.wire(bt, 0, rt, 0); self.wire(rt, 0, mg, 0); self.wire(rt, 1, mg, 0); self.wire(mg, 0, 5, 0)
        self.nid += 3
    def info(self, match, title, text):
        """Hover help. match = object number, a toggle's name, or a button's label."""
        hits = 0
        for bx in (x["box"] for x in self.B):
            if isinstance(match, int):
                ok = bx["id"] == "obj-%d" % match
            else:
                ok = bx["maxclass"] == "live.text" and match in (bx.get("varname"), bx.get("text"))
            if ok:
                bx["annotation_name"] = title      # heading in Live's Info View
                bx["annotation"] = text            # body in Live's Info View
                bx["hint"] = text                  # tooltip
                hits += 1
        assert hits == 1, (match, hits)

    def engine(self, initmsg, audio=False, mode="simpler", indexer=True):
        # the code lives inside the device. MODE tells the shared script which device it is in
        self.box(5, "v8.codebox", None, [20, 210, 160, 22], nout=7, outt=[""] * 7, filename="none",
                 code='var MODE = "%s";\n' % mode + source("randomsimpler.js"),
                 saved_object_attributes={"parameter_enable": 0})
        if indexer:      # Node (ships with Max): finds the user's folders and builds the sample index
            self.box(8, "node.codebox", None, [200, 210, 160, 22], nout=2, outt=["", ""],
                     code=source("indexer.js"),
                     saved_object_attributes={"autostart": 0, "defer": 1, "restart": 0, "watch": 0})
            self.wire(5, 6, 8, 0); self.wire(8, 0, 5, 0)
        self.box(9, N, "prepend set", [20, 280, 90, 22], outt=[""])
        self.box(12, N, "loadbang", [430, 150, 70, 22], outt=["bang"])
        self.box(21, N, "delay 800", [430, 185, 70, 22], outt=["bang"])
        self.box(13, M, initmsg, [430, 220, 60, 22], nin=2, outt=[""])
        if audio:                                  # audio effect: pass the signal straight through
            self.box(14, N, "plugin~", [540, 150, 60, 22], nin=2, nout=2, outt=["signal", "signal"])
            self.box(15, N, "plugout~", [540, 185, 60, 22], nin=2, nout=0)
            self.wire(14, 0, 15, 0); self.wire(14, 1, 15, 1)
        else:
            self.box(14, N, "midiin", [540, 150, 60, 22], nin=0, outt=["int"])
            self.box(15, N, "midiout", [540, 185, 60, 22], nout=0)
        self.wire(5, 2, 9, 0); self.wire(9, 0, 4, 0)
        self.wire(12, 0, 21, 0); self.wire(21, 0, 13, 0); self.wire(13, 0, 5, 0)
        self.wire(14, 0, 15, 0)

def write_amxd(p, name, h, kind=b"mmmm", sub="MIDI Effects/Max MIDI Effect"):
    pat = {"patcher": {"fileversion": 1,
                       "appversion": {"major": 8, "minor": 5, "revision": 0,
                                      "architecture": "x64", "modernui": 1},
                       "rect": [100.0, 100.0, 760.0, 520.0], "openinpresentation": 1,
                       "boxes": p.B, "lines": p.L}}
    payload = json.dumps(pat, indent=1).encode("utf-8") + b"\n\x00"
    def be(tag, *v):
        b = b"".join(struct.pack(">I", x) for x in v); return tag + struct.pack(">I", 8 + len(b)) + b
    def st(tag, s, pad):
        b = s.encode("utf-8"); b += b"\x00" * (pad - len(b)); return tag + struct.pack(">I", 8 + len(b)) + b
    entry = (st(b"type", "JSON", 4) + st(b"fnam", name, (len(name) // 4 + 1) * 4)
             + be(b"sz32", len(payload)) + be(b"of32", 16) + be(b"vers", 0)
             + be(b"flag", 0x11) + be(b"mdat", int(time.time()) + 2082844800))
    dire = b"dire" + struct.pack(">I", 8 + len(entry)) + entry
    dlst = b"dlst" + struct.pack(">I", 8 + len(dire)) + dire
    body = b"mx@c" + struct.pack(">III", 16, 0, 16 + len(payload)) + payload + dlst
    out = (b"ampf" + struct.pack("<I", 4) + kind + b"meta" + struct.pack("<I", 4)
           + struct.pack("<I", 7) + b"ptch" + struct.pack("<I", len(body)) + body)
    path = os.path.normpath(os.path.join(OUTDIR, "..", "..", *sub.split("/"), name))
    open(path, "wb").write(out)
    BUILT.append(path)
    v = open(path, "rb").read()
    assert v[8:12] == kind and struct.unpack("<I", v[28:32])[0] == len(v) - 32
    off = struct.unpack(">I", v[44:48])[0]; assert v[32 + off:32 + off + 4] == b"dlst"
    json.loads(v[48:48 + len(payload) - 2].decode("utf-8"))
    print("wrote", path, len(out), "bytes")

CHIP_INFO = {
    "Kick": "kicks", "Snare": "snares and rims", "Clap": "claps", "Hat": "closed, open and pedal hi-hats",
    "Cymb": "rides, crashes and other cymbals", "Tom": "toms", "Perc": "percussion (shakers, congas, bells...)",
    "Loop": "loops of any kind", "Bass": "bass sounds", "Keys": "piano, electric piano, organ, clav and synth keys",
    "Str": "strings", "Pad": "pads", "Lead": "leads",
    "Synth": "playable synth sounds: anything Live tags as a synth, lead or pad that is not a loop",
    "Gtr": "guitars and plucked sounds", "Brass": "brass", "Vox": "voices and vocals",
    "FX": "effects, sweeps, noise, impacts and foley"}

def describe_picker(p, what):
    """Help shared by Random Simpler and Random Loop."""
    p.info(19, "Search", "Type to narrow the pick to %ss whose folder or file name contains this text. "
                         "Several words match any of them. Regular expressions work." % what)
    p.info(X, "Clear search", "Empties the search box.")
    p.info(DOTS, "Sample folder", "Choose the folder to pick from. It is scanned right away, and again in the "
                                  "background whenever the list is older than 12 hours. Choose it again to rescan now.")
    p.info(BACK, "Previous", "Loads the %s picked before this one." % what)
    p.info(FWD, "Next", "Steps forward again after going back.")
    p.info(33, "History", "The last 20 picks, newest first. Choose one to load it again.")
    p.info("key_0", "Any key", "No key filter.")
    for n in range(1, 13):
        p.info("key_%d" % n, "Key " + KEYS[n],
               "Only %ss in %s. Uses Live's Key label, or the key written in the file name. "
               "Click again to release." % (what, KEYS[n]))
    p.info("key_13", "Major", "Only %ss in a major key. Combines with a note." % what)
    p.info("key_14", "Minor", "Only %ss in a minor key. Combines with a note." % what)

def describe_simpler(p):
    describe_picker(p, "sample")
    p.info("RANDOM  SAMPLE", "Random Sample", "Loads a random sample from your library into the Simpler on this "
           "track. It respects the search text, category and key chosen here.")
    p.info(500, "Any category", "No category filter.")       # 500 = the first chip button
    for name, text in CHIP_INFO.items():
        p.info(name, name, "Only %s. Uses Live's own tags; file names where Live has none." % text)

def describe_loop(p):
    describe_picker(p, "loop")
    p.info("RANDOM  LOOP", "Random Loop", "Puts a random loop into this track's clip slot in the selected scene, "
           "warped and looping. Replaces the loop that is there; if it was playing, the new one is launched.")
    p.info("KEYED", "Keyed only", "Only pick loops whose key is known, so Tune always has something to work with.")
    p.info("TUNE", "Tune to song", "Transposes each loop from its own key to the scale set in Live's control bar. "
           "Major and minor are matched through the relative key. Off puts the loop back to its original pitch.")
    p.info("QUANT", "Quantise 1/16", "When on, each loop is quantised to a 1/16 grid as it is loaded. "
           "Switching it on also quantises the loop that is there. It cannot be undone from here; use Undo.")
    p.info(31, "Groove", "Applies a groove from the Groove Pool to the loop, now and for every loop "
           "loaded after. Grooves change playback only.")
    p.info("tune_direction", "Tune direction", "Whether Tune transposes up or down to reach the song's key.")
    p.info(46, "Loop type", "Which kind of loop to pick: drums, tops, percussion, bass, music (any pitched loop "
           "without drums), pad, keys, vocals or effects. Uses Live's own tags.")

def describe_seq(p):
    p.info("kick", "Kick pattern", "Writes four on the floor into the selected clip slot.")
    p.info("hats", "Hat pattern", "Writes offbeat hits, on the 'and' of every beat, into the selected clip slot.")
    p.info("perc", "Random percussion", "Writes a new random 16th-note pattern into the selected clip slot. "
           "Press again for another.")
    p.info("RND VEL", "Random velocity", "When on, written notes get varied velocities instead of fixed ones.")
    p.info("LEGATO", "Legato", "When on, each written note is stretched to the start of the next one.")
    p.info(31, "Groove", "Applies a groove from Live's Groove Pool to the clip in the selected slot. "
           "Grooves change playback only; use Commit in the clip to write them into the notes.")
    for i in range(16):
        p.info(300 + i * 3, "Step %d" % (i + 1), "Adds or removes a 16th note at step %d of the clip in the "
               "selected slot. The clip keeps playing while you edit." % (i + 1))

# ---------------- device 1: the sample picker ----------------
BACK, FWD, DOTS, X = chr(0x25c0), chr(0x25b6), chr(0x2026), chr(0x2715)
p = Patch()
# row 1: magnifier, search field, clear, browse
p.box(45, "fpic", None, [500, 40, 18, 18], [13, 8, 18, 18], nin=1, nout=1, outt=["jit_matrix"],
      pic="search.svg", autofit=1, ignoreclick=1)        # an icon that ships with Max
p.box(19, "textedit", None, [300, 320, 160, 22], [38, 6, 298, 22], nin=1, nout=4,
      outt=[""] * 4,
      bgcolor=[0.21, 0.21, 0.23, 1.0], textcolor=[0.93, 0.93, 0.93, 1.0],
      bgcolor2=[0.21, 0.21, 0.23, 1.0], bordercolor=[0.13, 0.13, 0.14, 1.0],
      fontsize=11.0, fontname="Ableton Sans Medium", keymode=1)
p.box(20, N, "prepend filter", [300, 355, 100, 22], outt=[""])
p.button(X, [340, 6, 26, 22], "clearfilter", 20, 150)          # obj-100/101/102
p.box(35, M, "clear", [200, 150, 50, 22], nin=2, outt=[""])     # X also empties the box
p.wire(101, 0, 35, 0); p.wire(101, 1, 35, 0); p.wire(35, 0, 19, 0)
p.button(DOTS, [372, 6, 38, 22], "folder", 20, 40)
# row 2: preset-style navigator  < [ current sample v ] >
p.button(BACK, [10, 36, 30, 24], "back", 110, 40)
p.box(33, "umenu", None, [480, 455, 180, 22], [44, 36, 332, 24],
      nin=1, nout=4, outt=["int", "", "", ""], items="no sample yet")
p.box(34, N, "prepend histpick", [480, 510, 110, 22], outt=[""])
p.button(FWD, [380, 36, 30, 24], "fwd", 200, 40)
# row 3: the one big action
p.button("RANDOM  SAMPLE", [10, 64, 400, 28], "random", 290, 40)
# rows 4+5: category chips. two short rows so every label is readable
def tabs(i, name, items, y):
    p.box(i, "live.tab", None, [480, 500 + y, 400, 20], [10, y, 400, 20], nin=1, nout=3,
          outt=["", "", "float"], parameter_enable=1, varname=name,
          saved_attribute_attributes={"valueof": {
              "parameter_enum": items, "parameter_longname": name,
              "parameter_mmax": len(items) - 1, "parameter_shortname": name,
              "parameter_type": 2, "parameter_unitstyle": 9}})
CHIPS = ["Any", "Kick", "Snare", "Clap", "Hat", "Cymb", "Tom", "Perc", "Loop",
         "Bass", "Keys", "Str", "Pad", "Lead", "Synth", "Gtr", "Brass", "Vox", "FX"]
p.box(48, N, "route " + " ".join(str(n) for n in range(len(CHIPS))), [20, 700, 620, 22],
      nout=len(CHIPS) + 1, outt=[""] * (len(CHIPS) + 1))
p.wire(5, 0, 48, 0)                                  # js lights exactly one chip
for n, name in enumerate(CHIPS):
    row, col, per = (0, n, 9) if n < 9 else (1, n - 9, 10)
    w = 400.0 / per
    tg, mg = 500 + n * 2, 501 + n * 2
    p.box(tg, "live.text", name, [20 + n * 42, 740, 40, 20], [10 + col * w, 96 + row * 22, w - 2, 20],
          nout=1, outt=[""], **toggle_attrs(name))
    p.box(mg, M, "chip %d" % n, [20 + n * 42, 770, 40, 22], nin=2, outt=[""])
    p.wire(tg, 0, mg, 0); p.wire(mg, 0, 5, 0); p.wire(48, n, tg, 0)
# row 5: warnings only
keyrow(p, 140)
p.box(4, C, "", [20, 180, 300, 20], [10, 164, 400, 16], nout=0)
p.engine("init")
p.box(6, N, "opendialog fold", [300, 210, 110, 22], nout=2, outt=["", "bang"])
p.box(7, N, "prepend setfolder", [300, 245, 115, 22], outt=[""])
p.wire(5, 1, 6, 0); p.wire(6, 0, 7, 0); p.wire(7, 0, 5, 0)
p.wire(19, 0, 20, 0); p.wire(20, 0, 5, 0)
p.wire(33, 0, 34, 0); p.wire(34, 0, 5, 0)
p.wire(5, 5, 33, 0)
describe_simpler(p)
write_amxd(p, "Random Simpler.amxd", 86)

# ---------------- device 2: the sequencer ----------------
p = Patch()
p.label(41, "STEPS", 4)
p.label(42, "CLIP", 30)
p.label(43, "FEEL", 56)
for i in range(16):
    tg, mg, rc = 300 + i * 3, 301 + i * 3, 302 + i * 3
    p.box(tg, "led", None, [20 + i * 26, 150, 20, 20], [66 + i * 21, 2, 19, 20],
          nout=1, outt=["int"], oncolor=YELLOW, offcolor=[0.38, 0.38, 0.4, 1.0],
          bgcolor=[0.28, 0.28, 0.3, 1.0])
    p.box(mg, M, "cell %d $1" % i, [20 + i * 26, 185, 70, 22], nin=2, outt=[""])
    p.box(rc, N, "r step%d" % i, [20 + i * 26, 115, 60, 22], outt=[""])
    p.wire(tg, 0, mg, 0); p.wire(mg, 0, 5, 0); p.wire(rc, 0, tg, 0)
for k, (txt, pres, cmd) in enumerate([("kick", [66, 28, 114, 22], "kick"),
                                      ("hats", [184, 28, 114, 22], "hats"),
                                      ("perc", [302, 28, 108, 22], "perc")]):
    p.button(txt, pres, cmd, 20 + k * 70, 250)
p.box(26, "live.text", "RND VEL", [480, 280, 80, 22], [66, 54, 76, 22],
      nout=1, outt=[""], **toggle_attrs("RND VEL"))
p.box(27, N, "prepend randvel", [480, 315, 110, 22], outt=[""])
p.box(29, "live.text", "LEGATO", [480, 385, 80, 22], [146, 54, 76, 22],
      nout=1, outt=[""], **toggle_attrs("LEGATO"))
p.box(30, N, "prepend legato", [480, 420, 100, 22], outt=[""])
p.box(31, "umenu", None, [480, 455, 140, 22], [226, 54, 184, 22],
      nin=1, nout=4, outt=["int", "", "", ""], items="no groove")
p.box(32, N, "prepend groove", [480, 510, 100, 22], outt=[""])
p.box(4, C, "", [20, 180, 300, 20], [10, 80, 400, 16], nout=0)
p.engine("initseq", mode="seq", indexer=False)
p.wire(26, 0, 27, 0); p.wire(27, 0, 5, 0)
p.wire(29, 0, 30, 0); p.wire(30, 0, 5, 0)
p.wire(31, 0, 32, 0); p.wire(32, 0, 5, 0)
p.wire(5, 5, 31, 0)
describe_seq(p)
write_amxd(p, "Random Seq.amxd", 112)

# ---------------- device 3: random loop into an audio clip slot (audio effect) ----------------
p = Patch()
p.box(45, "fpic", None, [500, 40, 18, 18], [13, 8, 18, 18], nin=1, nout=1, outt=["jit_matrix"],
      pic="search.svg", autofit=1, ignoreclick=1)        # an icon that ships with Max
p.box(19, "textedit", None, [300, 320, 160, 22], [38, 6, 298, 22], nin=1, nout=4,
      outt=[""] * 4,
      bgcolor=[0.21, 0.21, 0.23, 1.0], textcolor=[0.93, 0.93, 0.93, 1.0],
      bgcolor2=[0.21, 0.21, 0.23, 1.0], bordercolor=[0.13, 0.13, 0.14, 1.0],
      fontsize=11.0, fontname="Ableton Sans Medium", keymode=1)
p.box(20, N, "prepend filter", [300, 355, 100, 22], outt=[""])
p.button(X, [340, 6, 26, 22], "clearfilter", 20, 150)          # obj-100/101/102
p.box(35, M, "clear", [200, 150, 50, 22], nin=2, outt=[""])
p.wire(101, 0, 35, 0); p.wire(101, 1, 35, 0); p.wire(35, 0, 19, 0)
p.button(DOTS, [372, 6, 38, 22], "folder", 20, 40)
p.button(BACK, [10, 36, 30, 24], "back", 110, 40)
p.box(33, "umenu", None, [480, 455, 180, 22], [44, 36, 180, 24],
      nin=1, nout=4, outt=["int", "", "", ""], items="no loop yet")
p.box(34, N, "prepend histpick", [480, 510, 110, 22], outt=[""])
p.button(FWD, [228, 36, 30, 24], "fwd", 200, 40)
# feel: quantise the audio to 1/16, and a groove from the Groove Pool
p.box(76, "live.text", "1/16", [960, 40, 60, 22], [264, 36, 58, 24], nout=1, outt=[""], **toggle_attrs("QUANT"))
p.box(77, N, "prepend quant", [960, 75, 90, 22], outt=[""])
p.box(31, "umenu", None, [960, 110, 140, 22], [326, 36, 84, 24],
      nin=1, nout=4, outt=["int", "", "", ""], items="no groove")
p.box(32, N, "prepend groove", [960, 145, 100, 22], outt=[""])
p.wire(76, 0, 77, 0); p.wire(77, 0, 5, 0)
p.wire(31, 0, 32, 0); p.wire(32, 0, 5, 0)
p.wire(5, 4, 31, 0)                                  # js fills the groove menu
p.button("RANDOM  LOOP", [10, 64, 176, 28], "random", 290, 40)
p.box(74, "live.text", "KEYED", [860, 40, 70, 22], [190, 64, 70, 28], nout=1, outt=[""], **toggle_attrs("KEYED"))
p.box(75, N, "prepend keyed", [860, 75, 90, 22], outt=[""])
p.wire(74, 0, 75, 0); p.wire(75, 0, 5, 0)
# tune to song: on/off, and which way to transpose
p.box(70, "live.text", "TUNE", [660, 40, 80, 22], [264, 64, 84, 28], nout=1, outt=[""], **toggle_attrs("TUNE"))
p.box(71, N, "prepend tune", [660, 75, 90, 22], outt=[""])
updown = toggle_attrs("tune_direction"); updown["texton"] = "DOWN"
p.box(72, "live.text", "UP", [760, 40, 60, 22], [352, 64, 58, 28], nout=1, outt=[""], **updown)
p.box(73, N, "prepend tunedir", [760, 75, 100, 22], outt=[""])
p.wire(70, 0, 71, 0); p.wire(71, 0, 5, 0)
p.wire(72, 0, 73, 0); p.wire(73, 0, 5, 0)
tabs(46, "loops", ["Any", "Drums", "Tops", "Perc", "Bass", "Music", "Pad", "Keys", "Vox", "FX"], 96)
p.box(47, N, "prepend setloop", [480, 660, 100, 22], outt=[""])
p.wire(46, 0, 47, 0); p.wire(47, 0, 5, 0)
keyrow(p, 120)
p.box(4, C, "", [20, 180, 300, 20], [10, 144, 400, 16], nout=0)
p.engine("initloop", audio=True, mode="loop")
p.box(6, N, "opendialog fold", [300, 210, 110, 22], nout=2, outt=["", "bang"])
p.box(7, N, "prepend setfolder", [300, 245, 115, 22], outt=[""])
p.wire(5, 1, 6, 0); p.wire(6, 0, 7, 0); p.wire(7, 0, 5, 0)
p.wire(19, 0, 20, 0); p.wire(20, 0, 5, 0)
p.wire(33, 0, 34, 0); p.wire(34, 0, 5, 0)
p.wire(5, 5, 33, 0)
describe_loop(p)
write_amxd(p, "Random Loop.amxd", 140, kind=b"aaaa", sub="Audio Effects/Max Audio Effect")

# ---------------- what to send to other people ----------------
README = """RANDOM SAMPLE DEVICES for Ableton Live
======================================
You need Ableton Live 12.4 or newer with Max for Live (included in Live Suite). Windows or Mac.

INSTALL
Drag the three .amxd files into Live's browser under User Library (or straight onto a track).
There is nothing else to install.

FIRST USE
Random Simpler and Random Loop need to know where your samples are: click the "..." button in the
device and choose your sample folder (sub-folders are included). It scans once; a big collection
takes a moment. After that the list refreshes itself in the background.

Random Simpler  put it on a MIDI track with a Simpler after it; press the button for a random sample.
Random Seq      put it on a MIDI track, select an empty clip slot, press a pattern button.
Random Loop     put it on an audio track, select a scene, press the button.
"""
dist = os.path.join(HERE, "dist")
os.makedirs(dist, exist_ok=True)
zpath = os.path.join(dist, "Random Sample Devices.zip")
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for f in BUILT:
        z.write(f, os.path.basename(f))
    z.writestr("README.txt", README.replace("\n", "\r\n"))
print("wrote", zpath)
