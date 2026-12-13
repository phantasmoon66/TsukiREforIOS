// Export and Import on the opening page (web/app/js/home.js): the browser's state to and from the original game's save file, savedata000
// (web/app/js/gamesave.js reads and writes the file, savefile.js is the browser's side).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const { GAME, FLOW_BITS, DEFAULT_CONFIG, CARRY, configToPort, portToConfig, globalName, isGameSave, readSystem, writeSystem, freeRecords, carryRoom, clearCarried, readCarried, writeCarried, crc32 } = await import("../../web/app/js/gamesave.js");
const { FILE_NAME, KEYS, LOCAL, NOTE, OWN, IMPORTED, SAVES, hasImported, importedLabel, loadedData, removeImported, exportSaves, hasProgress, importSaves, portState, readSaves, savesReplaced,
  savesImported, savesEarlier, ownSaves, packSave, carrySaves, carriedSaves, cleanSave, safeHtml, exportFile, importFile, removeFile } = await import("../../web/app/js/savefile.js");
const { TABS, PLAY, SAVE, SAVE_PLATES, FULL_PLATE, CIEL_PLATE, SAVE_TEXT } = await import("../../web/app/js/home.js");
const { fullSaveFile } = await import("../../web/app/js/fullsave.js");
const { arcSaveFile } = await import("../../web/app/js/arcsave.js");
const source = (name) => readFileSync(new URL(`../../web/app/${name}`, import.meta.url), "utf8");

function memory(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, map: m };
}
const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const read = new Uint8Array(GAME.readBlocks); read[0] = 3; read[7] = 200; read[GAME.readBlocks - 1] = 9;
const STATE = {
  settings: { textSpeed: 20, readSpeed: 5, autoPage: 4000, autoClick: 1500, skipRead: true, voiceOn: false, voiceStop: false, wholeUnread: true, wholeRead: false, skipConfirm: true,
    fastForward: "full", fadeUnread: false, fadeRead: true },
  volumes: { bgm: 0.55, se: 0.2, sys: 0, bgmMute: true, seMute: false, sysMute: true, chars: Array.from({ length: 19 }, (_, i) => 30 + i), charOn: Array.from({ length: 19 }, (_, i) => i !== 5) },
  globals: { G002: 5, G005: 3, G008: 389, G069: 1, G499: 65535 },
  flow: { started: [1, 2, 485, 575], completed: [1, 557], secondary: [564, 565, 1267] },
  seen: [0, 9, 2834, 0xc7f], music: [1, 2, 95, 0x417], movies: ["op1_arc", "op2_ciel"], readBlocks: read,
};
const stored = (s = STATE) => ({
  "tsuki.settings": JSON.stringify(s.settings), "tsuki.volumes": JSON.stringify(s.volumes), "tsuki.globals": JSON.stringify(s.globals),
  "tsuki.flow.v2": JSON.stringify({ ...s.flow, migrated: true }), "tsuki.unlocks.v1": JSON.stringify({ images: [], seen: s.seen, music: s.music, movies: s.movies }),
  "tsuki.readBlocks": b64(s.readBlocks),
});

test("every name the game keeps in the browser is one that goes across or one of the few that stay with the browser", () => {
  const dir = new URL("../../web/app/js/", import.meta.url);
  const used = new Set();
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".js"))) {
    for (const line of readFileSync(new URL(f, dir), "utf8").split("\n")) {
      if (/^\s*\/\//.test(line)) continue;
      for (const m of line.matchAll(/"(tsuki\.[A-Za-z0-9.]+)"/g)) used.add(m[1]);
    }
  }
  const known = new Set([...Object.keys(KEYS), ...LOCAL, NOTE, OWN, "tsuki.files"]);
  assert.deepEqual([...used].filter((k) => !known.has(k)), [], "a new name: list it in savefile.js KEYS (and carry it) or LOCAL");
});

test("the file's layout: the system data's parts end to end, 140 records after it", () => {
  assert.equal(GAME.size, 4091904);
  assert.equal(GAME.config + GAME.configSize, GAME.globals);
  assert.equal(GAME.globals + 2 * GAME.globalCount, GAME.seen);
  assert.equal(GAME.seen + GAME.seenBytes, GAME.read);
  assert.equal(GAME.musicBit + GAME.musicCount, GAME.seenBytes * 8, "pictures' bits, then a bit a music number, fill the 0x213 bytes");
  assert.ok(GAME.read + GAME.readBlocks <= GAME.newest && GAME.choices + GAME.choiceBytes <= GAME.system);
  assert.equal(GAME.records + GAME.slots * GAME.stride, GAME.size);
  assert.deepEqual(FLOW_BITS, { started: [110, 0, 576], completed: [300, 0, 576], secondary: [400, 564, 704] }, "the bits decode_save.py reads (0x926b0 / 0x922c0 / 0x92300)");
  assert.equal(DEFAULT_CONFIG.length, GAME.configSize);
  assert.equal(FILE_NAME, "savedata000");
  assert.equal(globalName(5), "G005");
});

test("the game's first config is the port's own defaults", () => {
  const { settings, volumes } = configToPort(DEFAULT_CONFIG);
  assert.deepEqual(settings, { textSpeed: 35, readSpeed: 15, autoPage: 3000, autoClick: 2200, skipRead: false, voiceOn: true, voiceStop: true, wholeUnread: false, wholeRead: false,
    skipConfirm: false, fastForward: "read", fadeUnread: true, fadeRead: true }, "main.js DEFAULTS");
  assert.deepEqual(volumes, { bgm: 0.4, se: 0.4, sys: 0.1, bgmMute: false, seMute: false, sysMute: false, chars: Array(19).fill(50), charOn: Array(19).fill(true) }, "audio.js VOLUME_DEFAULTS");
  const main = source("js/main.js");
  assert.match(main, /const DEFAULTS = \{ textSpeed: 35, readSpeed: 15, autoPage: 3000, autoClick: 2200, skipRead: false, voiceOn: true, voiceStop: true,\n  wholeUnread: false, wholeRead: false, skipConfirm: false, fastForward: "read", fadeUnread: true, fadeRead: true, discordPresence: false \};/);
});

test("a config written from the port's settings reads back the same; fields with no setting stay as the base has them", () => {
  const c = portToConfig(STATE.settings, STATE.volumes);
  assert.deepEqual(configToPort(c), { settings: STATE.settings, volumes: STATE.volumes });
  const known = new Set([4, 5, 6, 7, 8, 9, 0xa, 0xb, 0xe, 0xf, 0x10, 0x11, 0x1c, 0x1d, 0x1e, 0x24, 0x25, 0x26, 0x27, 0x2e, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e, 0x60, 0x61, 0x62, 0x64, 0x65, 0x66,
    ...Array.from({ length: 38 }, (_, i) => 0x34 + i)]);
  for (let i = 0; i < c.length; i++) if (!known.has(i)) assert.equal(c[i], DEFAULT_CONFIG[i], `+0x${i.toString(16)}`);
  const base = Uint8Array.from(DEFAULT_CONFIG); base[0x12] = 0; base[0x13] = 0; base[0x28] = 7;
  const over = portToConfig({ textSpeed: 12 }, {}, base);
  assert.equal(over[0xe], 12);
  assert.equal(over[0x28], 7);
  assert.equal(over[0x12], 0);
  assert.deepEqual(configToPort(over).settings.readSpeed, 15, "a setting the port does not have keeps the base's");
});

test("system data written from the port's state reads back the same", () => {
  const sys = writeSystem(STATE);
  const file = new Uint8Array(GAME.size); file.set(sys);
  assert.equal(isGameSave(file), true);
  const got = readSystem(file);
  for (const k of ["settings", "volumes", "globals", "flow", "seen", "music", "movies"]) assert.deepEqual(got[k], STATE[k], k);
  assert.deepEqual([...got.readBlocks], [...STATE.readBlocks]);
  // where the bits are
  const g = (n) => sys[GAME.globals + 2 * n] | (sys[GAME.globals + 2 * n + 1] << 8);
  assert.equal(g(110), (1 << 1) | (1 << 2), "scenes 1 and 2 started");
  assert.equal(g(110 + 30), 1 << 5, "485");
  assert.equal(g(300 + 34), 1 << 13, "557 completed");
  assert.equal(g(400), 3, "lines 564 and 565");
  assert.equal(g(5), 3, "both opening movies");
  assert.equal(sys[GAME.seen] & 1, 1);
  assert.equal(sys[GAME.seen + (0xc80 >> 3)] & 0b110, 0b110, "music 1 and 2 at bits 0xc81, 0xc82");
  assert.equal(sys[GAME.read + 7], 200);
});

test("over a base: what the port has no copy of stays, and progress is never taken away", () => {
  const base = new Uint8Array(GAME.size);
  base.set(writeSystem({ ...STATE, globals: { G002: 1, G031: 77 }, flow: { started: [3], completed: [3], secondary: [600] }, seen: [44], music: [7], movies: [], readBlocks: Uint8Array.of(9, 0, 0, 0, 0, 0, 0, 1) }));
  base[GAME.choices + 5] = 0x81; base[GAME.newest] = 85; base[GAME.config + 0x28] = 9;
  const sys = writeSystem(STATE, base);
  const file = new Uint8Array(GAME.size); file.set(sys);
  const got = readSystem(file);
  assert.equal(sys[GAME.choices + 5], 0x81, "the choices taken");
  assert.equal(got.newest, 85);
  assert.equal(sys[GAME.config + 0x28], 9);
  assert.equal(got.globals.G031, 77, "a global the port never touched");
  assert.equal(got.globals.G002, 5, "one it has is the port's");
  assert.deepEqual(got.flow.started, [1, 2, 3, 485, 575]);
  assert.deepEqual(got.seen, [0, 9, 44, 2834, 0xc7f]);
  assert.deepEqual(got.music, [1, 2, 7, 95, 0x417]);
  assert.equal(got.readBlocks[0], 9, "the higher read mark");
  assert.equal(got.readBlocks[7], 200);
});

test("Export: a savedata000 of the browser's state; nothing when the game has not been played here", () => {
  assert.equal(exportSaves(memory()), null);
  const fresh = { "tsuki.flow.v2": JSON.stringify({ started: [], completed: [], secondary: [], migrated: true }), "tsuki.settings": "{}", "tsuki.readBlocks": "AAAA", "tsuki.saves": "{}", "tsuki.autosaves": "[]" };
  assert.equal(hasProgress(memory(fresh)), false, "what a first visit writes by itself is not the game having been played");
  assert.equal(exportSaves(memory(fresh)), null);
  for (const [k, v] of [["tsuki.saves", JSON.stringify({ 4: {} })], ["tsuki.autosaves", "[{}]"], ["tsuki.quicksave", "{}"], ["tsuki.flow.v2", JSON.stringify({ started: [485] })]]) {
    assert.equal(hasProgress(memory({ ...fresh, [k]: v })), true, k);
  }
  const file = exportSaves(memory(stored()));
  assert.equal(file.length, GAME.size);
  const got = readSaves(file);
  for (const k of ["settings", "volumes", "globals", "flow", "seen", "music", "movies"]) assert.deepEqual(got[k], STATE[k], k);
  // pictures an older version recorded by name go out as their bits
  const old = stored(); old["tsuki.unlocks.v1"] = JSON.stringify({ images: ["IMG0007"], seen: [1], music: [], movies: [] });
  assert.deepEqual(readSaves(exportSaves(memory(old), null, { IMG0007: 321 })).seen, [1, 321]);
});

test("Import: the file's settings and progress over the browser's own, which are put aside; Remove puts them back as they were", () => {
  const sys = readSaves(exportSaves(memory(stored())));
  const mine = { "tsuki.globals": JSON.stringify({ G002: 9, G050: 1 }), "tsuki.flow.v2": JSON.stringify({ started: [7], completed: [7] }), "tsuki.read": "AQID",
    "tsuki.settings": JSON.stringify({ textSpeed: 1 }), "tsuki.volumes": JSON.stringify({ voice: 1, bgm: 1 }) };
  const rest = { "tsuki.saves": JSON.stringify({ 3: { script: 1 } }), "tsuki.autosaves": "[{}]", "tsuki.quicksave": "{}", "tsuki.keys": "{\"skip\":\"KeyS\"}", "tsuki.welcomed": "1" };
  const there = memory({ ...mine, ...rest });
  assert.equal(savesReplaced(), false);
  assert.equal(hasImported(there), false);
  importSaves(sys, there);
  assert.equal(savesReplaced(), true, "from here the page's own state is not saved over it (main.js pagehide)");
  assert.equal(hasImported(there), true);
  const now = portState(there);
  for (const k of ["settings", "globals", "flow", "seen", "music", "movies"]) assert.deepEqual(now[k], STATE[k], k);
  assert.deepEqual(JSON.parse(there.getItem("tsuki.volumes")), { voice: 1, ...STATE.volumes });
  assert.deepEqual([...now.readBlocks], [...STATE.readBlocks]);
  const flow = JSON.parse(there.getItem("tsuki.flow.v2"));
  assert.equal(flow.migrated && flow.endingsInferred, true, "the game's own bits: nothing is worked out from read history");
  assert.equal(there.getItem("tsuki.read"), null);
  for (const [k, v] of Object.entries(rest)) assert.equal(there.getItem(k), v, `${k}: the saves made here, the keys and the pages shown are not touched`);
  // the browser's own, aside: each name an import writes, with what was there (null where there was nothing)
  const own = JSON.parse(there.getItem(OWN));
  assert.deepEqual(Object.keys(own).sort(), [...IMPORTED, "label"].sort());
  assert.deepEqual(own, { ...mine, "tsuki.unlocks.v1": null, "tsuki.readBlocks": null, label: "savedata000" }, "and what is loaded, for the page to say");
  assert.equal(importedLabel(there), "savedata000");
  // a second file over the first: what is aside stays the browser's own, not the first file's
  importSaves({ ...sys, globals: { G002: 77 } }, there);
  assert.deepEqual(JSON.parse(there.getItem(OWN)), own);
  assert.equal(portState(there).globals.G002, 77);
  // playing with the file loaded makes saves; they stay
  there.setItem("tsuki.autosaves", "[{},{}]");
  // Remove: everything as it was before the file, and no file loaded
  assert.equal(removeImported(there), true);
  assert.deepEqual(Object.fromEntries(there.map), { ...mine, ...rest, "tsuki.autosaves": "[{},{}]" });
  assert.equal(hasImported(there), false);
  assert.equal(importedLabel(there), null);
  assert.equal(removeImported(there), false, "nothing loaded: nothing touched");
  assert.deepEqual(Object.fromEntries(there.map), { ...mine, ...rest, "tsuki.autosaves": "[{},{}]" });
  assert.match(source("js/main.js"), /addEventListener\("pagehide", \(\) => \{ presence\?\.suspend\(\); if \(!savesReplaced\(\)\) \{ autosave\(\); vm\.saveRead\(\); vm\.unlocks\.save\(\); \}/);
});

test("anything that is not the game's save file is refused, with a line for the player", () => {
  for (const bad of [null, new Uint8Array(0), new Uint8Array(100), new Uint8Array(GAME.size + 1), "text"]) assert.throws(() => readSaves(bad), /not the game's save file/);
  assert.throws(() => readSaves(new Uint8Array(GAME.size)), /empty or damaged; nothing was changed/);
  // the first word alone does not make it one: the game goes by +2 (gamesave.js)
  const stamped = new Uint8Array(GAME.size); stamped[0] = 0xed; stamped[1] = 3;
  assert.throws(() => readSaves(stamped), /empty or damaged; nothing was changed/);
});

// A save begun on the game's newer build (an emulator's, the PC build's own) has 0 for its first word, where one begun on the older build has
// 0x3ed: the game reads both, going by the 1 at +2. (A player's file from an emulator was refused as "empty or damaged", 2026-11-27.)
test("a save file whose first word is 0 is the game's own too: read as its 0x3ed twin, and exported with its first word as it was", () => {
  const twin = new Uint8Array(GAME.size); twin.set(writeSystem(STATE));
  twin[GAME.choices + 5] = 0x81; twin[GAME.newest] = 100; twin[GAME.config + 0x28] = 9;
  const file = twin.slice(); file[0] = 0; file[1] = 0;
  assert.deepEqual([twin[0] | (twin[1] << 8), twin[2]], [GAME.hasSystem, 1]);
  assert.equal(isGameSave(file), true);
  assert.deepEqual(readSaves(file), readSaves(twin));
  // over itself: the first word stays 0 and what the port keeps no copy of stays too
  const store = memory();
  importSaves(readSaves(file), store);
  const out = exportSaves(store, file);
  assert.equal(Buffer.compare(Buffer.from(out), Buffer.from(file)), 0, "imported and exported again, byte for byte");
  assert.deepEqual([out[0], out[1], out[2], out[GAME.choices + 5], out[GAME.newest], out[GAME.config + 0x28]], [0, 0, 1, 0x81, 100, 9]);
  // with no file to start from the first word is 0x3ed, which the game reads on either path
  const bare = exportSaves(store, null);
  assert.deepEqual([bare[0] | (bare[1] << 8), bare[2]], [GAME.hasSystem, 1]);
});

test("a browser that will not store the file keeps what it had, and nothing is put aside", () => {
  const sys = readSaves(exportSaves(memory(stored())));
  const store = memory({ "tsuki.globals": JSON.stringify({ G002: 9 }), "tsuki.settings": "{}", "tsuki.flow.v2": JSON.stringify({ started: [7] }) });
  const before = Object.fromEntries(store.map);
  let full = true;
  const set = store.setItem;
  store.setItem = (k, v) => { if (full && k === "tsuki.unlocks.v1") { full = false; throw Error("QuotaExceededError"); } set(k, v); };
  assert.throws(() => importSaves(sys, store), /would not store the file; nothing was changed/);
  assert.deepEqual(Object.fromEntries(store.map), before);
  assert.equal(hasImported(store), false);
});

test("what the browser holds now, for SAVE DATA's page: four figures counted as the game's own screens count, and whether a file is loaded", () => {
  assert.equal(loadedData(memory()), null, "nothing: the page says there is no save data");
  const chart = { groups: [{ parts: [{ flag: 1 }, { flag: 2 }, { flag: 0 }, { flag: 3 }] }, { parts: [{ flag: 485 }, { flag: 2 }] }] };
  const gallery = { seen: { IMG0007: 9 }, cg: [{ gate: 0, variants: [{ image: "A", bits: [0] }, { image: "B", bits: [5] }] }, { gate: 0, variants: [{ image: "C", bits: [9] }] }],
    music: [{ music: 1 }, { music: 3, also: [95] }, { music: 4 }] };
  const some = stored({ ...STATE, flow: { ...STATE.flow, completed: [1] } });
  const store = memory({ ...some, "tsuki.saves": JSON.stringify({ 0: {}, 7: {} }), "tsuki.autosaves": "[{}]", "tsuki.quicksave": "{}" });
  assert.deepEqual(loadedData(store, { chart, gallery }), { facts: [["1 / 4", "scenes completed"], ["2 / 3", "pictures"], ["2 / 3", "songs"],
    ["4", "saves made here: 2 in the list, 1 automatic, 1 quick"]], file: null });
  // (with the last Ciel-sensei episode complete the gallery lists every picture: unlocks.js COMPLETION_SCENE)
  assert.deepEqual(loadedData(memory(stored()), { chart, gallery }).facts[1], ["3 / 3", "pictures"]);
  assert.deepEqual(loadedData(memory(stored())).facts, [["2", "scenes completed"], ["4", "pictures"], ["4", "songs"], ["0", "saves made here"]], "without the game's tables, the bare counts");
  // one kind of save alone is named with its count
  const only = (extra) => loadedData(memory({ ...stored(), ...extra })).facts[3];
  assert.deepEqual(only({ "tsuki.autosaves": JSON.stringify(Array(19).fill({})) }), ["19", "automatic saves made here"]);
  assert.deepEqual(only({ "tsuki.autosaves": "[{}]" }), ["1", "automatic save made here"]);
  assert.deepEqual(only({ "tsuki.saves": JSON.stringify({ 1: {}, 2: {}, 3: {} }) }), ["3", "saves made here"]);
  assert.deepEqual(only({ "tsuki.quicksave": "{}" }), ["1", "quick save made here"]);
  // a file loaded: the figures are its own, and a line says so, even over a browser that had nothing
  const fresh = memory();
  importSaves(readSaves(exportSaves(memory(stored()))), fresh);
  const data = loadedData(fresh, { chart, gallery });
  assert.equal(data.facts.length, 4);
  assert.match(data.file, /^savedata000 is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed\. The saves are still the ones made here\.$/);
  removeImported(fresh);
  assert.equal(loadedData(fresh, { chart, gallery }), null);
  // side by side across the page: the page's own figures, four to a row (two on a phone held upright)
  const home = source("js/home.js");
  assert.match(home, /box\.append\(blockEl\(\["facts", data\.facts\.map\(\(\[n, what\]\) => \[n, tr\(what\)\]\)\]\)\);/);
  assert.match(source("style.css"), /\.wl-text \.hm-data \.wl-facts \{ grid-template-columns: repeat\(4, 1fr\);/);
  assert.match(source("touch.css"), /html\.touch\.upright \.hm-text \.hm-data \.wl-facts \{ grid-template-columns: repeat\(2, 1fr\); \}/);
});

test("the 100% save: a finished game's progress bundled with the app, loaded over the browser's own without its settings, and removed as a file is", () => {
  const file = fullSaveFile();
  assert.equal(file.length, GAME.size);
  const sys = readSaves(file);
  assert.deepEqual([sys.flow.started.length, sys.flow.completed.length, sys.flow.secondary.length], [556, 553, 630], "every scene and line of the chart");
  assert.deepEqual([sys.seen.length, sys.music.length, sys.movies], [2716, 116, ["op1_arc", "op2_ciel"]]);
  assert.ok(sys.flow.completed.includes(557), "the last Ciel-sensei episode: the gallery lists every picture");
  // nobody's settings travel with it, and there are no records
  assert.deepEqual(sys.settings, configToPort(DEFAULT_CONFIG).settings);
  assert.deepEqual(sys.volumes, configToPort(DEFAULT_CONFIG).volumes);
  assert.equal(sys.newest, 0);
  assert.ok(file.subarray(GAME.records).every((b) => b === 0));
  // loaded: the progress is its own, the settings stay the player's, and the page can say what is loaded
  const mine = { "tsuki.flow.v2": JSON.stringify({ started: [485], completed: [485] }), "tsuki.settings": JSON.stringify({ textSpeed: 50 }), "tsuki.volumes": JSON.stringify({ bgm: 0.9 }),
    "tsuki.saves": JSON.stringify({ 1: {} }) };
  const store = memory(mine);
  importSaves(sys, store, { label: SAVE_TEXT.full, keepSettings: true });
  assert.equal(portState(store).flow.completed.length, 553);
  assert.equal(store.getItem("tsuki.settings"), mine["tsuki.settings"]);
  assert.equal(store.getItem("tsuki.volumes"), mine["tsuki.volumes"]);
  assert.equal(importedLabel(store), "The 100% save");
  assert.match(loadedData(store).file, /^The 100% save is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed\. The saves are still the ones made here\.$/);
  // a file imported over it, then the 100% save again: the label follows, what is aside stays the player's own
  importSaves(sys, store);
  assert.equal(importedLabel(store), "savedata000");
  importSaves(sys, store, { label: SAVE_TEXT.full, keepSettings: true });
  // Remove takes it out like an imported file: everything as it was
  assert.equal(removeImported(store), true);
  assert.deepEqual(Object.fromEntries(store.map), mine);
  // made by the tool from a 100% save, the config replaced
  const fullTool = new URL("../../web-dev/tools/make_fullsave.py", import.meta.url);
  if (existsSync(fullTool)) assert.match(readFileSync(fullTool, "utf8"), /system\[CONFIG:CONFIG \+ CONFIG_SIZE\] = default/);
});

test("the Ciel route save: a game with Arcueid's route played to its end (G003 set), bundled with the app, loaded as the 100% save is", () => {
  const file = arcSaveFile();
  assert.equal(file.length, GAME.size);
  const sys = readSaves(file);
  assert.equal(sys.globals.G003, 1, "Arcueid's route finished: what 03_00_ARC03_5B's second row asks for");
  assert.equal(sys.globals.G002, 1, "the title at its stage after Arcueid's ending");
  assert.ok(sys.flow.completed.includes(14) && sys.flow.started.includes(560), "the route's last scene, and its ending");
  assert.ok(sys.flow.started.includes(544), "its Ciel-sensei episode, so the Ending List shows Arcueid's ending");
  assert.deepEqual([sys.flow.started.length, sys.flow.completed.length], [191, 190]);
  assert.deepEqual(sys.movies, ["op1_arc"]);
  // nothing of Ciel's route itself: none of its last days, its endings or its opening song
  assert.ok(!sys.flow.started.includes(562) && !sys.flow.started.includes(383) && sys.globals.G004 === undefined);
  // part of the 100% save (the reference save, where it is here): every scene, line, picture and song it has, a finished game has too
  const full = readSaves(fullSaveFile());
  for (const k of ["started", "completed", "secondary"]) assert.deepEqual(sys.flow[k].filter((n) => !full.flow[k].includes(n)), [], k);
  assert.deepEqual(sys.seen.filter((b) => !full.seen.includes(b)), []);
  assert.deepEqual(sys.music.filter((n) => !full.music.includes(n)), []);
  // nobody's settings and no records, as the 100% save
  assert.deepEqual(sys.settings, configToPort(DEFAULT_CONFIG).settings);
  assert.equal(sys.newest, 0);
  assert.ok(file.subarray(GAME.records).every((b) => b === 0));
  const mine = { "tsuki.flow.v2": JSON.stringify({ started: [485], completed: [485] }), "tsuki.settings": JSON.stringify({ textSpeed: 50 }) };
  const store = memory(mine);
  importSaves(sys, store, { label: SAVE_TEXT.ciel, keepSettings: true });
  assert.equal(store.getItem("tsuki.settings"), mine["tsuki.settings"]);
  assert.equal(JSON.parse(store.getItem("tsuki.globals")).G003, 1);
  assert.match(loadedData(store).file, /^The Ciel route save is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed\. The saves are still the ones made here\.$/);
  assert.equal(removeImported(store), true);
  assert.deepEqual(Object.fromEntries(store.map), mine);
  // made by the tool, which plays the route through the port's engine
  const arcTool = new URL("../../web-dev/tools/make_arcsave.mjs", import.meta.url);
  if (existsSync(arcTool)) assert.match(readFileSync(arcTool, "utf8"), /const ROUTE = \[/);
});

test("the opening page's SAVE DATA tab: the Nintendo format named, what is loaded now, and three of the panel's plates; Remove asks first, and the page loads again", () => {
  assert.equal(TABS[SAVE].plate, "SAVE DATA");
  const blocks = TABS[SAVE].sections[0].blocks, kinds = blocks.map((b) => (Array.isArray(b) ? b[0] : "text"));
  assert.deepEqual(kinds, ["text", "text", "data", "saves", "rows"]);
  assert.equal(TABS[SAVE].sections.length, 1, "the 100% save has no part of its own: its plate is in the row, its warning in its question");
  assert.deepEqual(blocks[4][1].map((r) => r[0]), ["Export", "Import", "Remove", "100% save", "Ciel route"], "what each plate does");
  assert.match(blocks[4][1][4][1], /^Loads a save in which Arcueid's route has been played to its end, which is what opens Ciel's route\. It asks first;/);
  assert.match(blocks[4][1][3][1], /It warns and asks first/);
  assert.match(blocks[1], /Export and Import use the Nintendo Switch game's own save format, the file savedata000/);
  assert.match(blocks[4][1][1][1], /put aside, not lost/);
  assert.match(blocks[4][1][2][1], /your own settings, progress and saves are back as they were/);
  assert.ok(!TABS[PLAY].sections[0].blocks.some((b) => b[0] === "saves"), "PLAY ONLINE keeps only its prompt");
  assert.deepEqual(TABS[PLAY].sections[0].blocks.at(-1), ["press"]);
  assert.deepEqual(SAVE_PLATES.map((p) => p.plate), ["EXPORT SAVES", "IMPORT SAVES", "REMOVE DATA"]);
  assert.deepEqual(FULL_PLATE, { act: "full", plate: "LOAD 100% SAVE", wider: 80 }, "a wider plate of its own: the words do not fit the others' 220");
  assert.deepEqual(CIEL_PLATE, { act: "ciel", plate: "START CIEL ROUTE", wider: 80 }, "as wide as the 100% save's");
  { const q = SAVE_TEXT.askRemove.split("\n"); assert.ok(q.length === 2 && q.every((line) => line.length <= 36), "the question fits the game's window, two lines"); }
  // the 100% save's warning is its question, shown when its plate is pressed: three lines, set smaller (ui.js dialog three)
  assert.equal(SAVE_TEXT.askFull, "Not recommended.\nOnly do this if you have finished the game.\nLoad the 100% save?");
  // the Ciel route save's question says what it loads: three lines, none wider than the 100% save's widest
  assert.equal(SAVE_TEXT.askCiel, "Loads a save with Arcueid's route finished,\nwhich opens Ciel's route.\nLoad it?");
  assert.ok(SAVE_TEXT.askCiel.split("\n").every((line) => line.length <= 43));
  assert.match(source("js/ui.js"), /box\.className = story \? "dialog story" : three \? "dialog three" : "dialog";/);
  assert.match(source("style.css"), /\.dialog\.three \.dialog-q \{ top: 428px; font-size: 34px; line-height: 54px; \}/);
  // on a phone held upright the stage is 1080 wide, not the game's 1920: the window is set in its middle, small enough to fit (it lay off the right edge)
  const touchCss = source("touch.css");
  assert.match(touchCss, /html\.touch\.upright #sysui \.dialog \{ inset: auto; left: 50%; top: 50%; width: 1920px; height: 1080px; margin: -540px 0 0 -960px; transform: scale\(1\.2\); transform-origin: 960px 540px; \}/);
  assert.ok(824 * 1.2 <= 1080, "the window inside the upright stage");
  assert.match(touchCss, /html\.touch\.upright #sysui \.dialog > \.sp:first-child \{ transform: scaleY\(2\.6\); \}/, "its backdrop over the stage's whole height");
  const home = source("js/home.js"), css = source("style.css");
  assert.match(home, /quickBarArt\(SAVE_PLATES\.map/, "the game's own plates, relettered as the tabs are");
  assert.match(home, /quickBarArt\(\[\{ label: tr\(FULL_PLATE\.plate\) \}\], \{ w: P\.w \+ FULL_PLATE\.wider, h: P\.h \}\)/);
  assert.match(home, /SAVE_PLATES\.forEach\(\(s, i\) => row\.append\(savePlate\(s, i\)\)\);\n\s*row\.append\(savePlate\(FULL_PLATE, 0, fullSheet, P\.w \+ FULL_PLATE\.wider\)\);/, "in the row, after REMOVE DATA");
  assert.match(home, /row\.append\(savePlate\(FULL_PLATE, 0, fullSheet, P\.w \+ FULL_PLATE\.wider\)\);[^\n]*\n\s*row\.append\(savePlate\(CIEL_PLATE, 0, cielSheet, P\.w \+ CIEL_PLATE\.wider\)\);/, "START CIEL ROUTE after it");
  assert.match(home, /quickBarArt\(\[\{ label: tr\(CIEL_PLATE\.plate\) \}\], \{ w: P\.w \+ CIEL_PLATE\.wider, h: P\.h \}\)/);
  assert.match(home, /ui\.dialog\(SAVE_TEXT\.askCiel, \(back\) => \{[\s\S]{0,260}load\(sys, bytes, \{ label: SAVE_TEXT\.ciel, keepSettings: true, note: SAVE_TEXT\.cielLoaded \}\);\n\s*\}, \(back\) => \{ back\(\); ui\.sel = NONE; \}, \{ startNo: true, three: true \}\);/,
    "it says what it loads and asks in the game's window, starting on No, and loads the progress alone");
  assert.match(home, /ciel: cielNow/);
  assert.match(home, /ui\.dialog\(SAVE_TEXT\.askFull, \(back\) => \{[\s\S]{0,260}load\(sys, bytes, \{ label: SAVE_TEXT\.full, keepSettings: true, note: SAVE_TEXT\.fullLoaded \}\);\n\s*\}, \(back\) => \{ back\(\); ui\.sel = NONE; \}, \{ startNo: true, three: true \}\);/,
    "it warns and asks in the game's window, starting on No, and loads the progress alone");
  // while a question is up the cursor is on its Yes / No, not on the page's plates: they are lit only by the page's own cursor
  assert.match(home, /const own = ui\.items, cursor = \(\) => \(ui\.items === own \? ui\.sel : NONE\);/);
  assert.match(home, /const on = i === cursor\(\);\n\s*b\.st\.step\(dt, on\);\n\s*const row = b\.st\.state === 4 \|\| i === tab \? 3 : on \? 2 : 1;/);
  assert.doesNotMatch(home, /i === ui\.sel/);
  assert.match(source("touch.css"), /html\.touch\.upright #sysui \.dialog::before \{ content: ""; position: absolute; inset: -1600px 0; \}/, "held upright, nothing under the window can be tapped");
  for (const part of ["savesBlock", "dataBlock"]) {
    assert.match(home, new RegExp(`const ${part} = \\(\\) => \\{`), `${part} is there`);
    assert.match(home, new RegExp(`return ${part}\\(\\);`), `${part} is drawn`);
  }
  assert.match(home, /say\(""\);\n\s*load\(sys, bytes\);/, "an import asks nothing: the browser's own data is only put aside");
  assert.match(home, /await keepBase\(bytes\);\n\s*ui\.fadeBlack\(black, 1, FADE\.out \* 2, \(\) => location\.reload\(\)\);/);
  assert.match(home, /exportFile\(localStorage, hasImported\(\) \? await loadBase\(\) : null, /, "with a file loaded an Export starts from it");
  assert.match(home, /a\.download = FILE_NAME;/);
  assert.match(home, /bytes = f\.size === GAME\.size \? new Uint8Array\(await f\.arrayBuffer\(\)\) : null;/, "a file of another size is not read");
  assert.match(home, /show\(SAVE\); ui\.select\(SAVE\); \}/, "back on SAVE DATA after the reload");
  assert.match(home, /\(k === "e" \|\| k === "E"\) && tab === SAVE &&/);
  assert.match(home, /\(k === "i" \|\| k === "I"\) && tab === SAVE &&/);
  assert.match(home, /if \(!hasImported\(\)\) \{ say\(SAVE_TEXT\.nothing, true\); return; \}\n\s*ui\.dialog\(SAVE_TEXT\.askRemove, async \(back\) => \{\n\s*back\(\);\n\s*if \(leaving\) return;\n\s*leaving = true;\n\s*try \{ if \(!\(await removeFile\(\)\)\) \{ leaving = false; return; \} \}/, "Remove asks in the game's window, only with a file loaded");
  assert.match(home, /\}, \(back\) => \{ back\(\); ui\.sel = NONE; \}, \{ startNo: true \}\);/, "starting on No");
  assert.match(home, /await dropBase\(\);\n\s*ui\.fadeBlack\(black, 1, FADE\.out \* 2, \(\) => location\.reload\(\)\);/, "the kept file goes too");
  assert.match(home, /data = loadedData\(localStorage, tables\);/);
  assert.match(css, /\.hm-save-row \{ display: flex; flex-wrap: wrap; justify-content: center;/);
});

// The 100% save shared on the project's server (data/tsuki/reference-saves; with the game's dump, so not in the repository): read, and written back.
const REAL = new URL("../../data/tsuki/reference-saves/discord-2026-11-07/savedata000", import.meta.url);
test("a real save of the original game: its progress as decode_save.py reads it, and written over itself it is the same file", { skip: !existsSync(REAL) }, () => {
  const file = new Uint8Array(readFileSync(REAL));
  const sys = readSaves(file);
  assert.deepEqual([sys.flow.started.length, sys.flow.completed.length, sys.flow.secondary.length], [556, 553, 630]);
  assert.deepEqual([sys.seen.length, sys.music.length, sys.movies.length, sys.newest], [2716, 116, 2, 85]);
  assert.equal(sys.settings.textSpeed, 33);
  assert.equal(sys.volumes.charOn[5], false);
  const store = memory();
  importSaves(sys, store);
  const out = exportSaves(store, file);
  assert.equal(Buffer.compare(Buffer.from(out), Buffer.from(file)), 0, "imported and exported again, byte for byte");
  // with no base only what the port keeps no copy of differs: the config's +0x12, the newest record, the choices taken
  const bare = exportSaves(store, null), differ = [];
  for (let i = 0; i < GAME.system; i++) if (bare[i] !== file[i]) differ.push(i);
  assert.ok(differ.every((o) => o === 0x16 || o === 0x17 || o === GAME.newest || (o >= GAME.choices && o < GAME.choices + GAME.choiceBytes)), differ.map((o) => o.toString(16)).join(" "));
});

// The PC build's own save, begun on it (first word 0; six scenes completed): read, and written back.
const OWN_BUILD = new URL("../../data/tsuki/user/savedata000.before-100-percent.2026-11-08", import.meta.url);
test("a real save begun on the newer build (first word 0): read, and written over itself it is the same file", { skip: !existsSync(OWN_BUILD) }, () => {
  const file = new Uint8Array(readFileSync(OWN_BUILD));
  assert.deepEqual([file[0], file[1], file[2]], [0, 0, 1]);
  const sys = readSaves(file);
  assert.equal(sys.flow.completed.length, 6);
  assert.ok(sys.seen.length > 0 && sys.readBlocks.some((v) => v > 0));
  const store = memory();
  importSaves(sys, store);
  assert.equal(Buffer.compare(Buffer.from(exportSaves(store, file)), Buffer.from(file)), 0, "imported and exported again, byte for byte");
});

// ---- the saves made here, carried in the file ---------------------------------------------------------------------------------------------------
// (the user, 2026-12-05: "Make the save files contain the saves as well and not just the progress")
const recordAt = (n) => GAME.records + GAME.stride * n;
const JPEG_BYTES = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const JPEG_URL = `data:image/jpeg;base64,${b64(JPEG_BYTES)}`;
const PAGE = '<span class="seg" data-line="0" data-k="0"><span class="ch on" style="">A</span> line<span class="dashrun" style="--n: 3;">―――</span></span>';
// A record of the port's shape (vm.js snapshot, main.js makeSave).
const record = (name, when, extra = {}) => ({ script: 3, pc: 40, vars: { F823: 1, F1118: 1 }, lang: "en",
  layers: [{ id: 5, image: "img1344", x: 242, alpha: 255, pivot: null, clip: [-196, 161, 2312, 758], tint: [0.07, 0.04, 0.007], absolute: false,
    tweens: { x: { a: 242, b: 242, ms: 0, elapsed: 0, ease: 0 } }, effects: {} }],
  pending: [], removed: [], ghosts: [], page: ["A line―――"], html: PAGE, waiting: true, pageEnd: false, voice: "A00_07_00_0046_0",
  audio: { bgm: { n: 50, vol: 0.4 }, se: [{ ch: 3, name: "MOON_SE02013", vol: 1, opts: { "017": 100 } }], last: [-1, -1], lastMusic: 50 }, delayed: [], when, name,
  flow: { path: [1, 2], secondary: [], current: 2 }, win: { open: true, fade: 1, whole: false }, hazes: { 10: { n: 495, start: -2916.6 } }, shake: { kind: "impact" },
  thumb: JPEG_URL, note: "A line―――", ...extra });
const SAVED = () => ({
  "tsuki.saves": JSON.stringify({ 0: record("00_00", 1000), 7: record("03_00_ARC03_4", 3000), 99: record("05_01_CIEL05_1", 2000, { choices: [{ value: 0, text: "Go <home>", locked: false }, { value: 1, text: "Stay", locked: true }] }) }),
  "tsuki.autosaves": JSON.stringify([record("05_01_CIEL05_1", 5000, { auto: true }), record("04_00_ARC04_1", 4000, { auto: true })]),
  "tsuki.quicksave": JSON.stringify(record("02_00_ARC02_2", 6000, { msgStart: true, noteText: "Quick." })),
});
// A database as the browser's (the little of it savefile.js uses), in memory; `broken`: one that refuses.
function database(broken = false) {
  const stores = new Map();
  const later = (fn) => setTimeout(fn, 0);
  return { stores, open() {
    const req = {};
    later(() => {
      if (broken) { req.error = Error("no database"); req.onerror?.(); return; }
      const db = { createObjectStore: (n) => stores.set(n, new Map()), close() {}, transaction: (n) => {
        const t = {}, data = stores.get(n);
        const run = (fn) => { const r = {}; later(() => { r.result = fn(); r.onsuccess?.(); later(() => t.oncomplete?.()); }); return r; };
        t.objectStore = () => ({ put: (v, k) => run(() => { data.set(k, structuredClone(v)); }), get: (k) => run(() => structuredClone(data.get(k))), delete: (k) => run(() => { data.delete(k); }) });
        return t;
      } };
      req.result = db;
      if (!stores.size) req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  } };
}

test("the port's saves ride in the records the game does not use: pieces in free records, their first words 0, the game's own records never written to", () => {
  assert.equal(CARRY.room, GAME.recordSize - 28);
  const file = new Uint8Array(GAME.size); file.set(writeSystem(STATE));
  assert.deepEqual([freeRecords(file).length, carryRoom(file)], [140, 140 * CARRY.room]);
  assert.equal(readCarried(file), null, "nothing carried");
  // three records the game uses (the list's first two, an automatic one), and one with something that is not the port's behind its 0
  const used = [0, 1, 100];
  for (const n of used) { file[recordAt(n)] = 0xf2; file[recordAt(n) + 1] = 3; file[recordAt(n) + 2] = 1; file.fill(0x5a, recordAt(n) + 8, recordAt(n) + GAME.recordSize); }
  file[recordAt(50) + 0x40] = 7;
  const game = file.slice();
  assert.equal(freeRecords(file).length, 136);
  assert.ok(!freeRecords(file).some((n) => used.includes(n) || n === 50));
  const stream = Uint8Array.from({ length: 3 * CARRY.room + 17 }, (_, i) => (i * 31 + 7) & 255);
  assert.equal(writeCarried(file, stream), true);
  assert.deepEqual([...readCarried(file)], [...stream]);
  // four pieces, in the first free records, each behind eight bytes of 0: the game still reads those records as not there (0xb6710)
  const pieces = Array.from({ length: GAME.slots }, (_, n) => n).filter((n) => String.fromCharCode(...file.subarray(recordAt(n) + 8, recordAt(n) + 12)) === "TSKP");
  assert.deepEqual(pieces, [2, 3, 4, 5]);
  for (const n of pieces) assert.ok(file.subarray(recordAt(n), recordAt(n) + 8).every((b) => b === 0));
  for (const n of [...used, 50]) assert.equal(Buffer.compare(Buffer.from(file.subarray(recordAt(n), recordAt(n + 1))), Buffer.from(game.subarray(recordAt(n), recordAt(n + 1)))), 0, `record ${n} as it was`);
  assert.equal(Buffer.compare(Buffer.from(file.subarray(0, GAME.records)), Buffer.from(game.subarray(0, GAME.records))), 0, "the system data as it was");
  assert.equal(freeRecords(file).length, 136, "a record holding a piece is free for the next export");
  // a shorter stream in their place leaves none of the old pieces; taken out, the file is the game's again byte for byte
  assert.equal(writeCarried(file, stream.subarray(0, 100)), true);
  assert.deepEqual([...readCarried(file)], [...stream.subarray(0, 100)]);
  assert.equal(clearCarried(file), 1);
  assert.equal(Buffer.compare(Buffer.from(file), Buffer.from(game)), 0);
  // the game saving over a piece, a byte gone wrong, a later version's pieces: nothing is read rather than something wrong
  writeCarried(file, stream);
  const hit = (change) => { const f = file.slice(); change(f); return readCarried(f); };
  assert.equal(hit((f) => { f[recordAt(3)] = 0xf2; f[recordAt(3) + 1] = 3; }), null, "a piece's record taken by the game");
  assert.equal(hit((f) => f.fill(0, recordAt(4), recordAt(5))), null, "a piece wiped");
  assert.equal(hit((f) => { f[recordAt(2) + 8 + CARRY.head + 5] ^= 1; }), null, "a byte changed");
  assert.equal(hit((f) => { f[recordAt(2) + 12] = 2; }), null, "another version");
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  // no room: every record in use (a finished game's file). Nothing is written and the file stays as it was
  const full = new Uint8Array(GAME.size); full.set(writeSystem(STATE));
  for (let n = 0; n < GAME.slots; n++) { full[recordAt(n)] = 0xed; full[recordAt(n) + 1] = 3; }
  const was = full.slice();
  assert.deepEqual([carryRoom(full), writeCarried(full, stream)], [0, false]);
  assert.equal(Buffer.compare(Buffer.from(full), Buffer.from(was)), 0);
});

test("Export puts the saves made here in the file, and they come back as they were: the list, the automatic ones in their order, the quick save", async () => {
  const here = memory({ ...stored(), ...SAVED() });
  assert.deepEqual(ownSaves(here).map((s) => [s.kind, s.slot, s.rec.when]), [[0, 7, 3000], [0, 99, 2000], [0, 0, 1000], [2, 0, 6000], [1, 0, 5000], [1, 1, 4000]],
    "the order they are carried in: the list's, newest first, the quick save, the automatic ones");
  const out = await exportFile(here);
  assert.deepEqual([out.saves, out.of], [6, 6]);
  // the game's own parts are what Export wrote before there were saves in it, and the game sees no record
  const plain = exportSaves(here);
  assert.equal(Buffer.compare(Buffer.from(out.file.subarray(0, GAME.records)), Buffer.from(plain.subarray(0, GAME.records))), 0);
  for (let n = 0; n < GAME.slots; n++) assert.equal(out.file[recordAt(n)] | out.file[recordAt(n) + 1], 0);
  assert.deepEqual(readSaves(out.file), readSaves(plain));
  const got = await carriedSaves(out.file);
  assert.equal(got.count, 6);
  assert.deepEqual(got.saves, JSON.parse(SAVED()["tsuki.saves"]));
  assert.deepEqual(got.autosaves, JSON.parse(SAVED()["tsuki.autosaves"]));
  assert.deepEqual(got.quick, JSON.parse(SAVED()["tsuki.quicksave"]));
  // nothing played and nothing saved: no file, as before; saves alone are something to export
  assert.equal(await exportFile(memory()), null);
  assert.equal((await exportFile(memory(SAVED()))).saves, 6);
  // the game's own file carries none
  assert.equal(await carriedSaves(plain), null);
  assert.equal(await carriedSaves(fullSaveFile()), null);
  assert.equal(await carriedSaves(arcSaveFile()), null);
});

test("over a loaded file: the game's records stay as they are, a file with no saves of the port's comes out byte for byte, and what does not fit is counted", async () => {
  // a game's file with three records in use, loaded here; nothing saved here: out as it came in
  const base = new Uint8Array(GAME.size); base.set(writeSystem(STATE));
  for (const n of [0, 1, 100]) { base[recordAt(n)] = 0xf2; base[recordAt(n) + 1] = 3; base[recordAt(n) + 2] = 1; base.fill(0x33, recordAt(n) + 8, recordAt(n) + GAME.recordSize); }
  const store = memory();
  importSaves(readSaves(base), store);
  const same = await exportFile(store, base);
  assert.deepEqual([same.saves, same.of], [0, 0]);
  assert.equal(Buffer.compare(Buffer.from(same.file), Buffer.from(base)), 0, "imported and exported again, byte for byte");
  // with saves made here since: they go in beside the game's records, which are as they were
  for (const [k, v] of Object.entries(SAVED())) store.setItem(k, v);
  const both = await exportFile(store, base);
  assert.deepEqual([both.saves, both.of], [6, 6]);
  for (const n of [0, 1, 100]) assert.equal(Buffer.compare(Buffer.from(both.file.subarray(recordAt(n), recordAt(n + 1))), Buffer.from(base.subarray(recordAt(n), recordAt(n + 1)))), 0);
  assert.equal((await carriedSaves(both.file)).count, 6);
  // exported over a file that already carries saves (its own export, loaded elsewhere): the list as it is now, not the file's older one
  store.setItem("tsuki.saves", JSON.stringify({ 4: record("06_00_ARC06_1", 9000) }));
  const again = await exportFile(store, both.file);
  assert.deepEqual(Object.keys((await carriedSaves(again.file)).saves), ["4"]);
  // a file with one free record: the saves that fit, the list's first, and the count says how many
  const tight = base.slice();
  for (let n = 0; n < GAME.slots; n++) if (n !== 60) { tight[recordAt(n)] = 0xed; tight[recordAt(n) + 1] = 3; }
  const big = "x".repeat(20000);
  const crowded = memory({ ...stored(), "tsuki.saves": JSON.stringify({ 1: record("00_00", 2000, { note: big }), 2: record("00_00", 1000, { note: big }) }),
    "tsuki.autosaves": JSON.stringify([record("00_00", 500, { auto: true })]), "tsuki.quicksave": JSON.stringify(record("00_00", 700)) });
  const packed = [];
  for (const one of ownSaves(crowded)) packed.push(await packSave(one));
  assert.ok(packed.reduce((n, p) => n + p.length, 0) < CARRY.room, "(deflated, all four fit one record)");
  const fits = await exportFile(crowded, tight);
  assert.deepEqual([fits.saves, fits.of], [4, 4]);
  const full = tight.slice(); full[recordAt(60)] = 0xed;
  const none = await exportFile(crowded, full);
  assert.deepEqual([none.saves, none.of], [0, 4], "every record in use: none of them fit, and the page says so");
  assert.equal(Buffer.compare(Buffer.from(none.file.subarray(GAME.records)), Buffer.from(full.subarray(GAME.records))), 0);
  // more than the room: the first of them in their order, the rest left out
  const file = new Uint8Array(GAME.size);
  for (let n = 1; n < GAME.slots; n++) file[recordAt(n)] = 1;
  const chunks = [new Uint8Array(20000), new Uint8Array(20000), new Uint8Array(5000)];
  chunks.forEach((c, i) => { c[0] = 0; c[1] = i; });
  assert.equal(carrySaves(file, chunks), 2, "the first and the third fit one record's room; the second does not");
});

test("a record that came in a file is checked: its page only the text window's own markup, its picture a JPEG, its names only names", async () => {
  // the text window's markup (textbox.js): spans, readings, italics, small raised letters, with their classes, data and the few styles
  for (const good of ["", "plain text & more", PAGE,
    '<span class="seg color3 edge1 glued" data-line="12" data-k="1" data-t="4"><ruby class="group"><span class="ch on" data-at="0">月</span><rt class="italic" data-len="2" style="opacity: 0.5;"><span class="ch on">つ</span></rt></ruby><i>x</i><sup class="archaic">y</sup></span>',
    '<span class="second" style="left: 12px; top: -40.5px; width: 300px;"><span class="ch glyph" data-n="3" style="width: 3em; background-position: 0 -5em;"></span></span>',
    '<span class="seg blockrun" data-dash-for="seg blockrun" style="--dash-join: -3px; --dash-end: 3px; width: 2.5em;">a &lt; b &amp; c</span>'])
    assert.equal(safeHtml(good), true, good);
  for (const bad of ['<script>alert(1)</script>', '<img src="x" onerror="alert(1)">', '<span onclick="alert(1)">a</span>', '<span class="seg"><a href="https://example.com">a</a></span>',
    '<span style="background: url(https://example.com/x)">a</span>', '<span style="width: expression(alert(1))">a</span>', '<span style="position: fixed">a</span>',
    '<span class="seg">unclosed', 'closed</span>', '<span><i>crossed</span></i>', "<span class='seg'>a</span>", '<span class=seg>a</span>', '<SPAN class="seg">a</SPAN>',
    '<span class="seg" >a</span>', '<span\nclass="seg">a</span>', '<span class="a&quot;b">a</span>', '<!-- note --><span>a</span>', '<svg><span>a</span></svg>', '<style>x</style>',
    '<iframe src="x"></iframe>', '<span data-x="a<b">a</span>', '<span id="text">a</span>', '<span class="seg"/>', 'a < b', 7, null, undefined, { html: "" }])
    assert.equal(safeHtml(bad), false, String(bad));
  assert.equal(safeHtml(`<span>${"a".repeat(400001)}</span>`), false, "longer than a page ever is");
  // the record: its shape, and nothing but numbers, flags and names outside its words
  const good = record("00_00", 1234);
  const { thumb, ...rest } = good;
  assert.deepEqual(cleanSave(good), rest, "a record of the port's own passes whole (its picture is put back from the file's own bytes)");
  assert.equal(cleanSave({ ...good, html: '<img src="x" onerror="alert(1)">' }).html, "", "a page that is not the text window's is left empty, the save kept");
  for (const bad of [null, [], "x", 5, { ...good, script: -1 }, { ...good, script: 1.5 }, { ...good, pc: "40" }, { ...good, name: "" }, { ...good, name: "../x" }, { ...good, layers: null }, { ...good, layers: ["x"] },
    { ...good, vars: [] }, { ...good, lang: "en<script>" }, { ...good, voice: "https://example.com/a" }, { ...good, layers: [{ id: 1, image: "//example.com/x" }] },
    { ...good, layers: [{ id: 1, image: "a/b" }] }, { ...good, audio: { se: [{ name: "x:y" }] } }, { ...good, pending: {} }, { ...good, page: "A line" }, { ...good, page: [{}] },
    { ...good, note: 5 }, { ...good, choices: "x" }, { ...good, choices: [[1]] }, { ...good, when: 1, extra: { a: { b: { c: { d: { e: { f: { g: { h: { i: { j: { k: { l: { m: { n: 1 } } } } } } } } } } } } } } },
    JSON.parse('{"__proto__": {"x": 1}, "script": 1, "pc": 1, "name": "a", "layers": [], "vars": {}}'), JSON.parse(`{"script": 1, "pc": 1, "name": "a", "layers": [], "vars": {"constructor": 1}}`)])
    assert.equal(cleanSave(bad), null, JSON.stringify(bad)?.slice(0, 80));
  assert.equal(cleanSave({ ...good, when: "soon" }).when, 0);
  assert.equal(cleanSave({ ...good, note: "x".repeat(8001) }), null, "longer than a line ever is");
  assert.deepEqual(cleanSave({ ...good, choices: [{ value: 0, text: 'A row with <b>marks</b> & "quotes"', locked: false }, "Save Progress?"] }).choices.length, 2, "a choice's rows are words: set as text, whatever is in them");
  // in a file: a bad record is left out and the others stand; a picture that is no JPEG is dropped; one unpacking into more than a record ever is, left out
  const entry = async (kind, slot, rec, how = 0, picture = new Uint8Array(0)) => {
    let body = new TextEncoder().encode(typeof rec === "string" ? rec : JSON.stringify(rec));
    if (how === 1) body = new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    const out = new Uint8Array(12 + body.length + picture.length), view = new DataView(out.buffer);
    out[0] = kind; out[1] = slot; out[2] = how; view.setUint32(4, body.length, true); view.setUint32(8, picture.length, true);
    out.set(body, 12); out.set(picture, 12 + body.length);
    return out;
  };
  const file = new Uint8Array(GAME.size); file.set(writeSystem(STATE));
  const entries = [await entry(0, 3, rest, 0, JPEG_BYTES), await entry(0, 4, { ...rest, voice: "javascript:alert(1)" }), await entry(0, 5, "{not json"), await entry(0, 6, rest, 0, Uint8Array.from([0x89, 0x50, 0x4e, 0x47])),
    await entry(0, 3, { ...rest, name: "twice" }), await entry(0, 100, rest), await entry(1, 39, rest), await entry(1, 2, rest), await entry(2, 0, { ...rest, auto: true }), await entry(2, 0, rest), await entry(7, 0, rest),
    await entry(0, 8, `{"script":1,"pc":1,"name":"a","layers":[],"vars":{},"note":"${" ".repeat(3 << 20)}"}`, 1), await entry(0, 9, { ...rest, html: "<script>x</script>" }, 1), await entry(0, 10, rest, 9)];
  assert.equal(carrySaves(file, entries), entries.length);
  const got = await carriedSaves(file);
  assert.deepEqual(Object.keys(got.saves), ["3", "6", "9"]);
  assert.equal(got.saves[3].thumb, JPEG_URL);
  assert.equal(got.saves[3].name, "00_00", "a slot given twice: the first stands");
  assert.equal(got.saves[6].thumb, undefined, "not a JPEG: no picture");
  assert.equal(got.saves[9].html, "");
  assert.deepEqual([got.autosaves.length, got.autosaves[0].auto, got.quick.auto, got.count], [1, true, undefined, 5]);
  // a stream that is not saves at all: none
  const junk = new Uint8Array(GAME.size); junk.set(writeSystem(STATE));
  writeCarried(junk, Uint8Array.from({ length: 5000 }, (_, i) => (i * 13) & 255));
  assert.equal(await carriedSaves(junk), null);
});

test("Import brings a file's saves in the list's place, the browser's own put aside and back with Remove; a file with none leaves the list alone", async () => {
  const file = (await exportFile(memory({ ...stored(), ...SAVED() }))).file, sys = readSaves(file);
  const theirs = SAVED();
  // a browser with nothing: the file's list, nothing to put aside (no database needed), and Remove leaves none
  const fresh = memory();
  assert.deepEqual(await importFile(sys, file, fresh, {}, database(true)), { saves: 6, of: 6, kept: true });
  for (const k of SAVES) assert.deepEqual(JSON.parse(fresh.getItem(k)), JSON.parse(theirs[k]), k);
  assert.equal(JSON.parse(fresh.getItem(OWN)).saves, "none");
  assert.equal(savesImported(fresh), true);
  const data = loadedData(fresh);
  assert.deepEqual(data.facts[3], ["6", "saves"]);
  assert.equal(data.file, "savedata000 is loaded: the scenes, pictures, songs and saves above are its own, and yours are put aside until it is removed.");
  assert.equal(await removeFile(fresh, database(true)), true);
  assert.deepEqual(Object.fromEntries(fresh.map), {});
  assert.equal(await removeFile(fresh, database()), false, "nothing loaded: nothing touched");
  // a browser with saves of its own: aside in the database, the file's in the list, and back as they were
  const mine = { ...stored({ ...STATE, globals: { G002: 1 } }), "tsuki.saves": JSON.stringify({ 2: record("01_00_ARC01_1", 50) }), "tsuki.autosaves": JSON.stringify([record("01_00_ARC01_2", 60, { auto: true })]) };
  const store = memory(mine), db = database();
  assert.deepEqual(await importFile(sys, file, store, {}, db), { saves: 6, of: 6, kept: true });
  assert.equal(JSON.parse(store.getItem(OWN)).saves, "kept");
  assert.deepEqual(db.stores.get("files").get("own.saves"), { "tsuki.saves": mine["tsuki.saves"], "tsuki.autosaves": mine["tsuki.autosaves"], "tsuki.quicksave": null });
  assert.deepEqual(Object.keys(JSON.parse(store.getItem("tsuki.saves"))), ["0", "7", "99"]);
  assert.ok(store.getItem(OWN).length < 20000, "the browser's own saves are not kept twice in local storage");
  // saved since, then another file over it (the 100% save, which carries none): the list stays, and what is aside is still the player's own
  store.setItem("tsuki.quicksave", JSON.stringify(record("09_00_ARC09_1", 7000)));
  const full = fullSaveFile();
  assert.deepEqual(await importFile(readSaves(full), full, store, { label: SAVE_TEXT.full, keepSettings: true }, db), { saves: 0, of: 0, kept: true });
  assert.equal(JSON.parse(store.getItem("tsuki.quicksave")).name, "09_00_ARC09_1");
  assert.equal(JSON.parse(store.getItem(OWN)).saves, "kept");
  // (they are the earlier file's, not the 100% save's, and the page's line says so)
  assert.equal(savesEarlier(store), true);
  assert.equal(loadedData(store).file, "The 100% save is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed. The saves are those of the file loaded before it.");
  assert.deepEqual(loadedData(store).facts[3], ["6", "saves"]);
  // a second file with saves: its list, the aside untouched
  const other = (await exportFile(memory({ ...stored(), "tsuki.saves": JSON.stringify({ 5: record("10_00_ARC10_1", 8000) }) }))).file;
  assert.deepEqual(await importFile(readSaves(other), other, store, {}, db), { saves: 1, of: 1, kept: true });
  assert.deepEqual([Object.keys(JSON.parse(store.getItem("tsuki.saves"))), store.getItem("tsuki.autosaves"), store.getItem("tsuki.quicksave")], [["5"], null, null]);
  assert.equal(savesEarlier(store), false);
  assert.match(loadedData(store).file, /^savedata000 is loaded: the scenes, pictures, songs and saves above are its own/);
  assert.equal(db.stores.get("files").get("own.saves")["tsuki.saves"], mine["tsuki.saves"]);
  assert.equal(await removeFile(store, db), true);
  assert.deepEqual(Object.fromEntries(store.map), mine, "everything as it was before the first file");
  assert.equal(db.stores.get("files").has("own.saves"), false);
  // a file that carries no saves: the list is not touched by Import or by Remove, as before
  const plain = exportSaves(memory(stored())), kept = memory(mine);
  assert.deepEqual(await importFile(readSaves(plain), plain, kept, {}, db), { saves: 0, of: 0, kept: true });
  assert.equal(savesImported(kept), false);
  assert.match(loadedData(kept).file, /The saves are still the ones made here\.$/);
  assert.deepEqual(loadedData(kept).facts[3], ["2", "saves made here: 1 in the list, 1 automatic"]);
  kept.setItem("tsuki.quicksave", JSON.stringify(record("09_00_ARC09_1", 7000)));
  assert.equal(await removeFile(kept, db), true);
  assert.deepEqual(Object.fromEntries(kept.map), { ...mine, "tsuki.quicksave": kept.getItem("tsuki.quicksave") }, "a save made while it was loaded is the player's own");
});

test("a file loaded before this version, and the 100% save first with a file's saves after it: the player's own list is what comes back", async () => {
  const mine = { ...stored({ ...STATE, globals: { G002: 1 } }), "tsuki.saves": JSON.stringify({ 2: record("01_00_ARC01_1", 50) }), "tsuki.quicksave": JSON.stringify(record("01_00_ARC01_2", 60)) };
  // what an earlier version left with a file loaded: the browser's own settings and progress under their names and the label, nothing about saves
  const old = memory(mine);
  importSaves(readSaves(fullSaveFile()), old, { label: SAVE_TEXT.full, keepSettings: true });
  assert.deepEqual(Object.keys(JSON.parse(old.getItem(OWN))).sort(), [...IMPORTED, "label"].sort());
  assert.equal(savesImported(old), false);
  assert.equal(savesEarlier(old), false);
  assert.match(loadedData(old).file, /^The 100% save is loaded: the scenes, pictures and songs above are its own.* The saves are still the ones made here\.$/);
  assert.deepEqual(loadedData(old).facts[3], ["2", "saves made here: 1 in the list, 1 quick"]);
  // Remove, in a browser with no database at all: settings and progress back, the list never touched, nothing thrown
  const before = memory(mine);
  importSaves(readSaves(fullSaveFile()), before, { label: SAVE_TEXT.full, keepSettings: true });
  assert.equal(await removeFile(before, database(true)), true);
  assert.deepEqual(Object.fromEntries(before.map), mine);
  // the 100% save loaded (by that version or this one), then a file with saves over it: the player's own list goes aside now, and comes back
  const file = (await exportFile(memory({ ...stored(), ...SAVED() }))).file, db = database();
  assert.deepEqual(await importFile(readSaves(file), file, old, {}, db), { saves: 6, of: 6, kept: true });
  assert.deepEqual(db.stores.get("files").get("own.saves"), { "tsuki.saves": mine["tsuki.saves"], "tsuki.autosaves": null, "tsuki.quicksave": mine["tsuki.quicksave"] });
  assert.equal(JSON.parse(old.getItem(OWN)).saves, "kept");
  assert.equal(savesEarlier(old), false);
  assert.equal(loadedData(old).file, "savedata000 is loaded: the scenes, pictures, songs and saves above are its own, and yours are put aside until it is removed.");
  assert.equal(await removeFile(old, db), true);
  assert.deepEqual(Object.fromEntries(old.map), mine, "as before the 100% save");
  assert.equal(db.stores.get("files").has("own.saves"), false);
});

test("the browser's own saves are never written over unless they are safely aside, and a browser short of room keeps what it can", async () => {
  const file = (await exportFile(memory({ ...stored(), ...SAVED() }))).file, sys = readSaves(file);
  const mine = { ...stored(), "tsuki.saves": JSON.stringify({ 2: record("01_00_ARC01_1", 50) }) };
  // no database to put them in: the file's settings and progress are loaded, its saves are not, and the list is the player's still
  const store = memory(mine);
  assert.deepEqual(await importFile(sys, file, store, {}, database(true)), { saves: 0, of: 6, kept: false });
  assert.equal(store.getItem("tsuki.saves"), mine["tsuki.saves"]);
  assert.equal(savesImported(store), false);
  assert.equal(hasImported(store), true);
  assert.equal(await removeFile(store, database(true)), true);
  assert.deepEqual(Object.fromEntries(store.map), mine);
  // what is aside cannot be read back at Remove (the database gone): the list stays as it is, the rest goes back
  const lost = memory(mine), db = database();
  await importFile(sys, file, lost, {}, db);
  db.stores.get("files").delete("own.saves");
  assert.equal(await removeFile(lost, db), true);
  assert.deepEqual(Object.keys(JSON.parse(lost.getItem("tsuki.saves"))), ["0", "7", "99"]);
  assert.equal(hasImported(lost), false);
  // short of room for the automatic saves: the list and the quick save whole, as many automatic ones as go in (the newest)
  const small = memory(), set = small.setItem;
  small.setItem = (k, v) => { if (k === "tsuki.autosaves" && JSON.parse(v).length > 1) throw Error("QuotaExceededError"); set(k, v); };
  assert.deepEqual(await importFile(sys, file, small, {}, database()), { saves: 5, of: 6, kept: true });
  assert.deepEqual(JSON.parse(small.getItem("tsuki.autosaves")).map((r) => r.when), [5000]);
  // no room for the list itself: nothing is changed, the player's own saves and progress as they were
  const tiny = memory(mine), put = tiny.setItem, own = database();
  tiny.setItem = (k, v) => { if (k === "tsuki.saves" && v !== mine["tsuki.saves"]) throw Error("QuotaExceededError"); put(k, v); };
  await assert.rejects(importFile(sys, file, tiny, {}, own), /would not store the file; nothing was changed/);
  assert.deepEqual(Object.fromEntries(tiny.map), mine);
  // Remove with no room to take the player's list back: nothing changed, and it says so
  const stuck = memory(mine), sdb = database();
  await importFile(sys, file, stuck, {}, sdb);
  const during = Object.fromEntries(stuck.map), take = stuck.setItem;
  stuck.setItem = (k, v) => { if (k === "tsuki.saves" && v === mine["tsuki.saves"]) throw Error("QuotaExceededError"); take(k, v); };
  await assert.rejects(removeFile(stuck, sdb), /would not take your own saves back; nothing was changed/);
  assert.deepEqual(Object.fromEntries(stuck.map), during);
  assert.equal(sdb.stores.get("files").has("own.saves"), true, "still aside for the next try");
});

test("SAVE DATA's page and its code say and do it: the saves go with the file, both ways", () => {
  const home = source("js/home.js"), rows = Object.fromEntries(TABS[SAVE].sections[0].blocks.find((b) => b[0] === "rows")[1]);
  assert.match(rows.Export, /The saves made here go in it too, for this site and its apps to load; the Switch game does not show them, and drops them from the file when it saves\.$/);
  assert.match(rows.Import, /and the saves in a file exported from this site or its apps\. A Switch game's own saves are not loaded\./);
  assert.match(rows.Remove, /your own settings, progress and saves are back as they were\.$/);
  assert.match(home, /out = await exportFile\(localStorage, hasImported\(\) \? await loadBase\(\) : null,/);
  assert.match(home, /got = await importFile\(sys, bytes, localStorage, how\);/);
  assert.match(home, /if \(!\(await removeFile\(\)\)\) \{ leaving = false; return; \}/);
  assert.doesNotMatch(home, /\bimportSaves\(|\bremoveImported\(|\bexportSaves\(/, "the page goes through the whole Export, Import and Remove");
  // the only place a record's page becomes markup, and so the one thing a carried record's page is checked for
  const vm = source("js/vm.js");
  assert.equal([...vm.matchAll(/\.innerHTML = /g)].length, 1);
  assert.match(vm, /el\.innerHTML = s\.html \|\| "";/);
  for (const f of readdirSync(new URL("../../web/app/js/", import.meta.url)).filter((n) => n.endsWith(".js") && !["vm.js", "touch.js"].includes(n)))
    assert.doesNotMatch(source(`js/${f}`), /innerHTML|insertAdjacentHTML|outerHTML/, `${f}: no markup from text`);
  // the tool that makes the Ciel route save still writes the game's parts alone
  const arcTool = new URL("../../web-dev/tools/make_arcsave.mjs", import.meta.url);
  if (existsSync(arcTool)) assert.match(readFileSync(arcTool, "utf8"), /const file = exportSaves\(storage, null, vm\.gallery\?\.seen \|\| null\);/);
});
