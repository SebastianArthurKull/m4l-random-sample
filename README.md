# Random Sample Devices for Ableton Live

Three Max for Live devices that pull random material out of your own sample library.

| Device | Type | What it does | Download |
| --- | --- | --- | --- |
| **Random Simpler** | MIDI effect | Loads a random sample into the Simpler on the same track. Filter by search text, category (kick, snare, bass, pad ...) and key. | [Random.Simpler.amxd](https://github.com/SebastianArthurKull/m4l-random-sample/releases/latest/download/Random.Simpler.amxd) |
| **Random Loop** | Audio effect | Drops a random loop into the track's clip slot, warped and looping. Filter by loop type and key, tune it to the song's scale, quantise it, apply a groove. | [Random.Loop.amxd](https://github.com/SebastianArthurKull/m4l-random-sample/releases/latest/download/Random.Loop.amxd) |
| **Random Seq** | MIDI effect | Writes kick, hat and random percussion patterns into a clip, with a 16-step grid, swing, legato and grooves. | [Random.Seq.amxd](https://github.com/SebastianArthurKull/m4l-random-sample/releases/latest/download/Random.Seq.amxd) |

Each device is a single `.amxd` file. There is nothing else to install.

## Requirements

- Ableton Live **12.4 or newer** (loading a sample into Simpler from a device does not exist in older versions)
- **Max for Live** (included in Live Suite)
- Windows or macOS

> **Status:** developed and used on Windows. macOS is written for but has not been tested yet.
> Reports are welcome in the issues.

## Install

1. Download the devices you want from the table above. Each `.amxd` is its own download; older versions are on the [releases page](../../releases).
2. Drag them into Live's browser under **User Library**, or straight onto a track.

GitHub replaces the spaces in file names with dots (`Random.Simpler.amxd`). Rename the files if you like; it makes no difference to how they work.

## First use

Random Simpler and Random Loop need to know where your samples are:

1. Click the **...** button in the device and choose your sample folder. Sub-folders are included.
2. Wait for the scan. A large library takes a few seconds; the status line shows progress.

After that the list refreshes itself in the background when it is older than 12 hours. Choose the
folder again to rescan right away.

- **Random Simpler:** put it on a MIDI track with a Simpler after it, then press the button.
- **Random Loop:** put it on an audio track, select a scene, press the button.
- **Random Seq:** put it on a MIDI track, select an empty clip slot, press a pattern button.

## How it works

- `randomsimpler.js` is the device logic. It is embedded in each device in a `[v8.codebox]`.
- `indexer.js` builds the sample index. It is embedded in a `[node.codebox]` and runs on the Node
  that ships with Max, so no extra software is needed. It reads the categories and keys from Live's
  own tag database and falls back to file names where Live has no tags.
- The index is stored outside the device, in `%LOCALAPPDATA%\RandomSample` on Windows and
  `~/Library/Application Support/RandomSample` on macOS. Deleting that folder resets everything.

## Build from source

```
python build_two.py
```

writes the three devices into your Live User Library and copies them to `dist/`.

The `check_*.js` files test the logic outside Live. `check_device.js` plays through a first run on a
fresh computer and needs Max's own Node:

```
"<Live>\Resources\Max\resources\packages\Node for Max\source\bin\pc_x64\node\node.exe" check_device.js
```

The other checks run against your own sample index with any Node.

## License

MIT
