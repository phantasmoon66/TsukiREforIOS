// savefile.js - the browser's saves to and from the original game's save file, savedata000 (gamesave.js has the file's layout): the opening page's
// Export and Import (home.js). The port's own; the game keeps its saves in that one file already.
//
// What goes across, and where the port keeps it (KEYS):
//   the config          tsuki.settings, tsuki.volumes (the fields the port has; gamesave.js CONFIG)
//   the globals         tsuki.globals; the flowchart's bits among them are tsuki.flow.v2
//   pictures and music  tsuki.unlocks.v1 (seen bits, music numbers, the two opening movies)
//   the read marks      tsuki.readBlocks
// Not in the file and left alone by both: the key bindings, the voice samples, the language, which pages were shown, the play time
// Discord's presence counts (LOCAL).
//
// The saves made here (the save list, the automatic saves, the quick save) go in the file too, in the records the game does not use (gamesave.js
// CARRY; "the saves made here, carried in the file" below): the game's own records are another thing, the engine's state, which the port neither
// reads nor writes, so a save made here is read back by the port alone and one made in the game by the game alone.
//
// Import loads the file's settings and progress over the browser's own, which are put aside first (OWN), not lost: Remove takes the file out again
// and puts them back as they were. A file that carries saves brings its list in place of the browser's, which is put aside as well (in the
// browser's database: two lists are more than local storage has room for) and comes back with Remove; a file that carries none (the game's own,
// the 100% save, the Ciel route save) leaves the list as it is. The file itself is kept too (in the browser's database, `base`), and an Export
// starts from it, so that what the port keeps no copy of (the choices taken, config fields with no setting, the file's records) comes out as it
// went in.
import { GAME, FILE_NAME, isGameSave, readSystem, writeSystem, carryRoom, clearCarried, readCarried, writeCarried } from "./gamesave.js";
import { cgLists, musicUnlocked } from "./unlocks.js";

export { FILE_NAME };
// The names the game's state is kept under here, with what each holds (for the test that every stored name is accounted for).
export const KEYS = {
  "tsuki.saves": "saves", "tsuki.autosaves": "saves", "tsuki.quicksave": "saves",
  "tsuki.globals": "progress", "tsuki.flow.v2": "progress", "tsuki.unlocks.v1": "progress", "tsuki.readBlocks": "progress", "tsuki.read": "progress",
  "tsuki.settings": "config", "tsuki.volumes": "config",
};
// Kept by this browser and never part of a save file: the key bindings, the config's voice samples, the first visit made, the touch hint learnt, the
// language (lang.js), the play time Discord's presence counts (presence.js); and the notes the opening page leaves itself across a reload, after an
// import or a change of language (session storage). (and, in the Android and desktop apps, the update's notes: update.js)
export const LOCAL = ["tsuki.keys", "tsuki.pad", "tsuki.voiceSamples", "tsuki.welcomed", "tsuki.touch.hint", "tsuki.lang", "tsuki.english", "tsuki.home.tab", "tsuki.update.seen", "tsuki.update.done", "tsuki.playtime"];
export const NOTE = "tsuki.home.loaded";
// The browser's own settings and progress while an imported file (or the 100% save) is loaded: { name: the stored value, or null where there was
// none }, and under "label" what is loaded, for the page to say. Under "saves", what became of the browser's own saves: nothing there, the list
// is still the browser's own (the file carried none); "none", there were none when a file's list was loaded; "kept", they are in the database
// (ASIDE) until Remove.
export const OWN = "tsuki.own";
// The saves' names: the list { slot: record }, the automatic saves [record, newest first], the quick save.
export const SAVES = ["tsuki.saves", "tsuki.autosaves", "tsuki.quicksave"];
// What an import writes, and so what is put aside and put back.
export const IMPORTED = ["tsuki.settings", "tsuki.volumes", "tsuki.globals", "tsuki.flow.v2", "tsuki.unlocks.v1", "tsuki.readBlocks", "tsuki.read"];
// Is an imported file loaded?
export function hasImported(storage = globalThis.localStorage) { try { return !!storage.getItem(OWN); } catch { return false; } }
// Is the save list a loaded file's (the browser's own put aside)?
export function savesImported(storage = globalThis.localStorage) {
  try { const own = JSON.parse(storage.getItem(OWN) ?? "null"); return !!own && (own.saves === "none" || own.saves === "kept"); } catch { return false; }
}
// Is that list an earlier file's, the file loaded now having brought none? (It stays: the 100% save over a file with saves keeps those saves.)
export function savesEarlier(storage = globalThis.localStorage) {
  try { return savesImported(storage) && JSON.parse(storage.getItem(OWN)).savesOf === "earlier"; } catch { return false; }
}
// What is loaded, as the import named it ("savedata000", "The 100% save"), or null with nothing loaded.
export function importedLabel(storage = globalThis.localStorage) {
  try { const own = JSON.parse(storage.getItem(OWN) ?? "null"); return own ? own.label || FILE_NAME : null; } catch { return null; }
}

let replaced = false;
// True once an import has been written: the page is about to load again, and nothing it still holds in memory may be saved over the file (main.js's
// pagehide).
export const savesReplaced = () => replaced;

const json = (storage, k, or) => { try { return JSON.parse(storage.getItem(k) ?? "null") ?? or; } catch { return or; } };
const fromBase64 = (s) => { try { return Uint8Array.from(atob(s || ""), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(0); } };
const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

// Has the game been played here? A save of any kind, or a scene started. (The settings and the empty progress lists are written by the first visit
// itself, so their names being there says nothing.) Export has nothing to give where it has not.
export function hasProgress(storage = globalThis.localStorage) {
  try { return hasSaves(storage) || (json(storage, "tsuki.flow.v2", {}).started || []).length > 0; } catch { return false; }
}
// Is there a save of any kind here?
export function hasSaves(storage = globalThis.localStorage) {
  return Object.keys(json(storage, "tsuki.saves", {})).length > 0 || json(storage, "tsuki.autosaves", []).length > 0 || !!storage.getItem("tsuki.quicksave");
}

// The port's state as gamesave.js writes it. seenOf: gallery.json's "seen" (picture name -> bit), for pictures an older version recorded by name.
export function portState(storage = globalThis.localStorage, seenOf = null) {
  const unlocks = json(storage, "tsuki.unlocks.v1", {}), flow = json(storage, "tsuki.flow.v2", {});
  const seen = new Set(unlocks.seen || []);
  if (seenOf) for (const name of unlocks.images || []) if (seenOf[name] !== undefined) seen.add(seenOf[name]);
  return {
    settings: json(storage, "tsuki.settings", {}), volumes: json(storage, "tsuki.volumes", {}), globals: json(storage, "tsuki.globals", {}),
    flow: { started: flow.started || [], completed: flow.completed || [], secondary: flow.secondary || [] },
    seen: [...seen], music: unlocks.music || [], movies: unlocks.movies || [], readBlocks: fromBase64(storage.getItem("tsuki.readBlocks")),
  };
}

// A savedata000 of the browser's state, or null when the game has not been played here. base: the file last imported (a Uint8Array), if any.
export function exportSaves(storage = globalThis.localStorage, base = null, seenOf = null) {
  if (!hasProgress(storage)) return null;
  const from = base && isGameSave(base) ? base : null, file = new Uint8Array(GAME.size);
  if (from) file.set(from);
  file.set(writeSystem(portState(storage, seenOf), from));
  return file;
}

// A file's bytes, checked: the parts as gamesave.js reads them. Throws an Error whose message is for the player.
export function readSaves(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== GAME.size) throw Error("That is not the game's save file (savedata000).");
  if (!isGameSave(bytes)) throw Error("That save file is empty or damaged; nothing was changed.");
  return readSystem(bytes);
}

// The file's parts over the browser's own, which are put aside first unless a file is loaded already (then they are aside, and the earlier file's
// parts are what is replaced). If the browser will not take them (no room, storage refused) everything is put back as it was and the error thrown.
//   label:        what is being loaded, kept for the page to say
//   keepSettings: the progress alone; the settings and volumes stay the browser's (the 100% save: it is somebody else's game, not their config)
//   saves:        the file's own saves ({ saves, autosaves, quick }: carriedSaves) to go in the list's place, with under `aside` what OWN is to
//                 say became of the browser's own (importFile sees to it that they are safe first). Without it the list is not touched.
// Returns how many of the file's saves were stored. Where the browser has not the room for them all, the oldest automatic ones are left out.
export function importSaves(sys, storage = globalThis.localStorage, { label = FILE_NAME, keepSettings = false, saves = null } = {}) {
  const names = saves ? [...IMPORTED, ...SAVES] : IMPORTED;
  const before = Object.fromEntries(names.map((k) => [k, storage.getItem(k)])), aside = storage.getItem(OWN);
  const put = (k, v) => { if (v === null || v === undefined) storage.removeItem(k); else storage.setItem(k, v); };
  let stored = 0;
  try {
    const own = aside ? JSON.parse(aside) : Object.fromEntries(IMPORTED.map((k) => [k, before[k]]));
    // (savesOf: a list an earlier file brought stays when this one brings none, and is then not this file's: loadedData's line)
    const list = saves ? { saves: saves.aside, savesOf: undefined } : own.saves === "kept" || own.saves === "none" ? { savesOf: "earlier" } : {};
    put(OWN, JSON.stringify({ ...own, label, ...list }));
    if (saves) stored = putSaves(storage, saves);
    if (!keepSettings) {
      put("tsuki.settings", JSON.stringify({ ...json(storage, "tsuki.settings", {}), ...sys.settings }));
      put("tsuki.volumes", JSON.stringify({ ...json(storage, "tsuki.volumes", {}), ...sys.volumes }));
    }
    put("tsuki.globals", JSON.stringify(sys.globals));
    // (migrated, endingsInferred: the file's bits are the game's own, so nothing is to be worked out from older read history)
    put("tsuki.flow.v2", JSON.stringify({ ...sys.flow, migrated: true, endingsInferred: true }));
    put("tsuki.unlocks.v1", JSON.stringify({ images: [], seen: sys.seen, music: sys.music, movies: sys.movies }));
    put("tsuki.readBlocks", toBase64(sys.readBlocks));
    put("tsuki.read", null);   // (the port's own older list of lines shown: the game's marks above stand for it)
  } catch (e) {
    // (the file's saves out first: the browser's own, which may be as large, would not go back in beside them)
    try { if (saves) for (const k of SAVES) storage.removeItem(k); for (const k of names) put(k, before[k]); put(OWN, aside); } catch { /* as much of it as the browser takes */ }
    throw Error("This browser would not store the file; nothing was changed.", { cause: e });
  }
  replaced = true;
  return stored;
}
// A file's saves in the list's place. Where the browser has not the room, with fewer of the automatic ones (the oldest go first, as when the port
// itself runs out: main.js autosave); the list and the quick save go in whole or the error is thrown.
function putSaves(storage, { saves = {}, autosaves = [], quick = null }) {
  for (const k of SAVES) storage.removeItem(k);
  const list = Object.keys(saves).length;
  if (list) storage.setItem("tsuki.saves", JSON.stringify(saves));
  if (quick) storage.setItem("tsuki.quicksave", JSON.stringify(quick));
  for (let n = autosaves.length; n > 0; n--) {
    try { storage.setItem("tsuki.autosaves", JSON.stringify(autosaves.slice(0, n))); return list + (quick ? 1 : 0) + n; } catch { /* full: fewer */ }
  }
  return list + (quick ? 1 : 0);
}

// Remove: the imported file's settings and progress out, and the browser's own back as they were before it was loaded. False when no file is
// loaded (nothing is touched). The kept file goes too (dropBase).
export function removeImported(storage = globalThis.localStorage) {
  let own = null;
  try { own = JSON.parse(storage.getItem(OWN) ?? "null"); } catch { /* not readable: nothing to put back */ }
  if (!own || typeof own !== "object") return false;
  for (const k of IMPORTED) { if (typeof own[k] === "string") storage.setItem(k, own[k]); else storage.removeItem(k); }
  storage.removeItem(OWN);
  replaced = true;   // (the page loads again, and what it holds in memory must not be written back: main.js pagehide)
  return true;
}

// What the browser holds now, for SAVE DATA's page: { facts, file }, or null when the game has not been played here and no file is loaded.
//   facts:  four figures with what each counts, [figure, what], set side by side across the page: scenes completed, pictures, songs, saves made here
//   file:   with an imported file loaded, the line that says the figures are its own
//   tables: { chart, gallery } (flowchart.json, gallery.json), so that a figure can be "of how many", as the game's own screens count them: the
//           flowchart's scenes, the pictures the CG gallery lists, the Music Player's rows. Without them the figures are the bare counts.
export function loadedData(storage = globalThis.localStorage, { chart = null, gallery = null } = {}) {
  const loaded = hasImported(storage);
  if (!hasProgress(storage) && !loaded) return null;
  const s = portState(storage, gallery?.seen || null);
  const flow = { started: new Set(s.flow.started), completed: new Set(s.flow.completed) };
  const unlocks = { seen: new Set(s.seen), images: new Set(json(storage, "tsuki.unlocks.v1", {}).images || []), music: new Set(s.music), movies: new Set(s.movies) };
  const facts = [];
  const scenes = chart ? [...new Set(chart.groups.flatMap((g) => g.parts).filter((p) => p.flag > 0).map((p) => p.flag))] : null;
  facts.push([scenes ? `${scenes.filter((n) => flow.completed.has(n)).length} / ${scenes.length}` : String(flow.completed.size), "scenes completed"]);
  if (gallery) {
    const all = gallery.cg.reduce((n, e) => n + e.variants.length, 0);
    facts.push([`${cgLists(gallery.cg, { unlocks, flow }).flat.length} / ${all}`, "pictures"]);
    facts.push([`${gallery.music.filter((t) => musicUnlocked(t, { unlocks, flow })).length} / ${gallery.music.length}`, "songs"]);
  } else {
    facts.push([String(unlocks.seen.size), "pictures"], [String(unlocks.music.size), "songs"]);
  }
  // the saves made here: one kind alone is named with its count; several are added up, and the line under the figure says which. With a loaded
  // file's list in their place (savesImported) they are the file's and what has been saved since: the count alone.
  const kinds = [[Object.keys(json(storage, "tsuki.saves", {})).length, "in the list", "save"], [json(storage, "tsuki.autosaves", []).length, "automatic", "automatic save"],
    [storage.getItem("tsuki.quicksave") ? 1 : 0, "quick", "quick save"]].filter(([n]) => n > 0);
  const total = kinds.reduce((n, k) => n + k[0], 0), theirs = savesImported(storage);
  if (theirs) facts.push([String(total), total === 1 ? "save" : "saves"]);
  else if (kinds.length === 1) facts.push([String(total), `${kinds[0][2]}${total === 1 ? "" : "s"} made here`]);
  else facts.push([String(total), kinds.length ? `saves made here: ${kinds.map(([n, how]) => `${n} ${how}`).join(", ")}` : "saves made here"]);
  const file = !loaded ? null
    : savesEarlier(storage) ? `${importedLabel(storage)} is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed. The saves are those of the file loaded before it.`
    : theirs ? `${importedLabel(storage)} is loaded: the scenes, pictures, songs and saves above are its own, and yours are put aside until it is removed.`
    : `${importedLabel(storage)} is loaded: the scenes, pictures and songs above are its own, and yours are put aside until it is removed. The saves are still the ones made here.`;
  return { facts, file };
}

// ---- the file last imported, kept whole (4 MB: more than local storage has room for), and the browser's own saves while a file's are loaded --
const DB = "tsuki.files", STORE = "files", ASIDE = "own.saves";
function database(idb) {
  return new Promise((done, fail) => {
    const open = idb.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => done(open.result);
    open.onerror = () => fail(open.error);
  });
}
// (all resolve even where the browser has no database or refuses it: there is then no base, and an Export is made from the port's state alone)
async function dbPut(key, value, idb) {
  try {
    const db = await database(idb);
    await new Promise((done, fail) => { const t = db.transaction(STORE, "readwrite"); t.objectStore(STORE).put(value, key); t.oncomplete = done; t.onerror = () => fail(t.error); t.onabort = () => fail(t.error); });
    db.close();
    return true;
  } catch { return false; }
}
async function dbDrop(key, idb) {
  try {
    const db = await database(idb);
    await new Promise((done, fail) => { const t = db.transaction(STORE, "readwrite"); t.objectStore(STORE).delete(key); t.oncomplete = done; t.onerror = () => fail(t.error); t.onabort = () => fail(t.error); });
    db.close();
    return true;
  } catch { return false; }
}
async function dbGet(key, idb) {
  try {
    const db = await database(idb);
    const got = await new Promise((done, fail) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
    db.close();
    return got ?? null;
  } catch { return null; }
}
export const keepBase = (bytes, idb = globalThis.indexedDB) => dbPut(FILE_NAME, bytes, idb);
export const dropBase = (idb = globalThis.indexedDB) => dbDrop(FILE_NAME, idb);
export async function loadBase(idb = globalThis.indexedDB) {
  const got = await dbGet(FILE_NAME, idb);
  return got instanceof Uint8Array ? got : got ? new Uint8Array(got) : null;
}

// ---- the saves made here, carried in the file (gamesave.js CARRY) ------------------------------------------------------------------------------
// The stream is one save after another, each:
//   its kind (0 the list, 1 automatic, 2 quick); its place (the list's slot; among the automatic ones, 0 the newest); how its record is packed
//   (0 as it is, 1 deflated); 0; the record's length and the picture's (32 bits each); the record, JSON without its picture; the picture, a JPEG
// They go in the order they are wanted, for a file with not the room for them all (a loaded file's own records leave less): the list's, newest
// first, the quick save, the automatic ones, newest first.
const KIND = { list: 0, auto: 1, quick: 2 };
const AUTO_SLOTS = 39, LIST_SLOTS = 100;
const JPEG = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
const LIMIT = { record: 1 << 20, picture: 1 << 18, text: 8000, html: 400000, nodes: 60000, depth: 12 };
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const put32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
const isRecord = (v) => !!v && typeof v === "object" && !Array.isArray(v);

// The saves the browser holds, in the order they are carried: [{ kind, slot, rec }].
export function ownSaves(storage = globalThis.localStorage) {
  const list = Object.entries(json(storage, "tsuki.saves", {})).filter(([k, v]) => /^\d+$/.test(k) && Number(k) < LIST_SLOTS && isRecord(v))
    .map(([k, rec]) => ({ kind: KIND.list, slot: Number(k), rec })).sort((a, b) => (b.rec.when || 0) - (a.rec.when || 0));
  const quick = json(storage, "tsuki.quicksave", null), autos = json(storage, "tsuki.autosaves", []);
  return [...list, ...(isRecord(quick) ? [{ kind: KIND.quick, slot: 0, rec: quick }] : []),
    ...(Array.isArray(autos) ? autos : []).filter(isRecord).slice(0, AUTO_SLOTS).map((rec, i) => ({ kind: KIND.auto, slot: i, rec }))];
}

// Bytes through the browser's own deflate (not in every browser: without it the records go as they are). cap: more than this out is refused, so
// that a few bytes cannot be made to unpack into more than a record ever is.
async function through(bytes, how, cap = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(how).getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > cap) { reader.cancel().catch(() => {}); throw Error("too large"); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
async function deflate(bytes) {
  if (typeof CompressionStream !== "function") return null;
  try { return await through(bytes, new CompressionStream("deflate")); } catch { return null; }
}
const inflate = (bytes, cap) => through(bytes, new DecompressionStream("deflate"), cap);

// One save as the stream holds it.
export async function packSave({ kind, slot, rec }) {
  const { thumb, ...rest } = rec;
  const m = typeof thumb === "string" ? JPEG.exec(thumb) : null, picture = m ? fromBase64(m[1]) : new Uint8Array(0);
  const plain = new TextEncoder().encode(JSON.stringify(rest)), small = await deflate(plain);
  const body = small && small.length < plain.length ? small : plain;
  const out = new Uint8Array(12 + body.length + picture.length);
  out[0] = kind; out[1] = slot; out[2] = body === small ? 1 : 0;
  put32(out, 4, body.length); put32(out, 8, picture.length);
  out.set(body, 12); out.set(picture, 12 + body.length);
  return out;
}
// As many of the packed saves as the file's free records hold, in the file (in place of any it carried). How many went in.
export function carrySaves(file, packed) {
  clearCarried(file);
  const room = carryRoom(file), kept = [];
  let used = 0;
  for (const p of packed) if (used + p.length <= room) { kept.push(p); used += p.length; }
  const stream = new Uint8Array(used);
  let at = 0;
  for (const p of kept) { stream.set(p, at); at += p.length; }
  return writeCarried(file, stream) ? kept.length : 0;
}

// ---- a record that came in a file: it is somebody else's bytes until it has been checked ------------------------------------------------------
// A save file is passed from hand to hand, and a record's page goes into the story's text window as markup (vm.js restore). So nothing of a carried
// record is taken on trust: its page must be the text window's own markup and nothing else (safeHtml), its picture a JPEG, every name in it a name
// (no address, no markup), and it must be a record's shape and size. One that is not is left out; a page that is not is left empty.
const NAME = /^[\w.+-]*$/, KEY = /^[\w.+-]+$/, NOT_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const TAGS = new Set(["span", "ruby", "rt", "i", "sup"]);
const STYLES = new Set(["width", "left", "top", "opacity", "background-position", "--n", "--dash-join", "--dash-end"]);
const TOKEN = /<(\/?)([a-z]+)((?: [a-z-]+="[^"<>]*")*)>|([^<]+)/y;
function safeAttr(name, value) {
  if (name === "class") return /^[\w -]*$/.test(value);
  if (/^data-[a-z-]+$/.test(name)) return /^[\w .-]*$/.test(value);
  if (name !== "style") return false;
  return value.split(";").every((d) => {
    if (!d.trim()) return true;
    const i = d.indexOf(":"), what = d.slice(0, i).trim(), v = d.slice(i + 1).trim();
    return i > 0 && STYLES.has(what) && v.length <= 48 && /^[-\w.% ]*$/.test(v);
  });
}
// Is this the text window's own markup (textbox.js) and nothing more? Text, and the few tags it writes, each closed in its turn, with only the
// attributes it gives them and plain values in those: no other tag, no script, no address, nothing a browser would read another way.
export function safeHtml(html) {
  if (typeof html !== "string" || html.length > LIMIT.html) return false;
  const open = [];
  for (let at = 0; at < html.length; ) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(html);
    if (!m) return false;
    at = TOKEN.lastIndex;
    if (m[4] !== undefined) continue;   // text
    const [, close, tag, attrs] = m;
    if (!TAGS.has(tag)) return false;
    if (close) { if (attrs || open.pop() !== tag) return false; continue; }
    open.push(tag);
    for (const a of attrs.matchAll(/ ([a-z-]+)="([^"<>]*)"/g)) if (!safeAttr(a[1], a[2])) return false;
  }
  return open.length === 0;
}
// A part of a record that holds no words of the story: numbers, true and false, nothing, names, and lists and tables of those.
function sound(v, budget, depth = 0) {
  if (--budget.left < 0) return false;
  if (v === null || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "string") return v.length <= 96 && NAME.test(v);
  if (typeof v !== "object" || depth > LIMIT.depth) return false;
  if (Array.isArray(v)) return v.every((x) => sound(x, budget, depth + 1));
  return Object.entries(v).every(([k, x]) => k.length <= 64 && KEY.test(k) && !NOT_KEYS.has(k) && sound(x, budget, depth + 1));
}
const words = (v) => typeof v === "string" && v.length <= LIMIT.text;
// The record checked, or null. Its picture is not part of it (carriedSaves gives it the file's own).
export function cleanSave(rec) {
  if (!isRecord(rec)) return null;
  const { html, thumb, page, note, noteText, choices, ...rest } = rec;
  const budget = { left: LIMIT.nodes };
  if (!sound(rest, budget)) return null;
  if (!Number.isInteger(rest.script) || rest.script < 0 || !Number.isInteger(rest.pc) || rest.pc < 0) return null;
  if (typeof rest.name !== "string" || !rest.name || !Array.isArray(rest.layers) || !rest.layers.every(isRecord) || !isRecord(rest.vars)) return null;
  for (const k of ["pending", "ghosts", "removed"]) if (rest[k] !== undefined && !Array.isArray(rest[k])) return null;
  if (typeof rest.when !== "number") rest.when = 0;
  // the story's words: the page's lines, the list's note, a choice's rows (text, never markup: textbox.js and ui.js set them as text)
  if (page !== undefined && !(Array.isArray(page) && page.length <= 400 && page.every(words))) return null;
  if (![note, noteText].every((v) => v === undefined || v === null || words(v))) return null;
  const row = (c) => c === null || words(c) || (isRecord(c) && Object.entries(c).every(([k, v]) => KEY.test(k) && !NOT_KEYS.has(k) && (words(v) || sound(v, budget))));
  if (choices !== undefined && choices !== null && !(Array.isArray(choices) && choices.length <= 64 && choices.every(row))) return null;
  const out = { ...rest, html: safeHtml(html) ? html : "" };
  if (page !== undefined) out.page = page;
  if (typeof note === "string") out.note = note;
  if (typeof noteText === "string") out.noteText = noteText;
  if (choices) out.choices = choices;
  return out;
}

// The saves a file carries, each checked: { saves: { slot: record }, autosaves: [record], quick: record or null, count }, or null when it carries
// none that can be read (the game's own file; one the game has saved since; one made by a later version of the port).
export async function carriedSaves(file) {
  const stream = readCarried(file);
  if (!stream) return null;
  const out = { saves: {}, autosaves: [], quick: null, count: 0 }, autos = [];
  for (let at = 0; at + 12 <= stream.length; ) {
    const kind = stream[at], slot = stream[at + 1], how = stream[at + 2], n = u32(stream, at + 4), p = u32(stream, at + 8), body = at + 12, end = body + n + p;
    if (end > stream.length || n > LIMIT.record || p > LIMIT.picture) break;   // (not a save: what was read before it stands)
    at = end;
    let rec = null;
    try {
      const plain = how === 1 ? await inflate(stream.subarray(body, body + n), LIMIT.record) : how === 0 ? stream.subarray(body, body + n) : null;
      rec = plain && cleanSave(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain)));
    } catch { rec = null; }
    if (!rec) continue;
    const picture = stream.subarray(body + n, end);
    if (picture.length > 3 && picture[0] === 0xff && picture[1] === 0xd8 && picture[2] === 0xff) rec.thumb = `data:image/jpeg;base64,${toBase64(picture)}`;
    if (kind === KIND.list && slot < LIST_SLOTS && !(slot in out.saves)) { delete rec.auto; out.saves[slot] = rec; }
    else if (kind === KIND.auto && slot < AUTO_SLOTS && !autos[slot]) { rec.auto = true; autos[slot] = rec; }
    else if (kind === KIND.quick && !out.quick) { delete rec.auto; out.quick = rec; }
    else continue;
    out.count++;
  }
  out.autosaves = autos.filter(Boolean);
  return out.count ? out : null;
}

// ---- Export, Import and Remove whole, as SAVE DATA does them -----------------------------------------------------------------------------------
// Export: the file of the browser's state (exportSaves) with the saves made here in it. { file, saves, of }: how many of them went in, of how
// many there are; or null when the game has not been played here.
export async function exportFile(storage = globalThis.localStorage, base = null, seenOf = null) {
  const file = exportSaves(storage, base, seenOf);
  if (!file) return null;
  const mine = ownSaves(storage), packed = [];
  for (const s of mine) packed.push(await packSave(s));
  return { file, saves: carrySaves(file, packed), of: mine.length };
}

// Import: the file's parts over the browser's own (importSaves) and, where it carries saves, those in the list's place, the browser's own list put
// aside first: in the database, and only once it is safely there is the list replaced. A browser that will not keep it (no database) keeps its own
// list, and the file's saves are not loaded.
//   bytes: the file (its saves are read from it); how: importSaves's label and keepSettings
// { saves: how many of the file's saves are in the list now, of: how many it carries, kept: false when they were not loaded for want of a
// place to put the browser's own }
export async function importFile(sys, bytes, storage = globalThis.localStorage, how = {}, idb = globalThis.indexedDB) {
  let carried = null, kept = true;
  try { carried = await carriedSaves(bytes); } catch { carried = null; }
  const of = carried ? carried.count : 0;
  if (carried) {
    let aside = null;
    try { aside = JSON.parse(storage.getItem(OWN) ?? "null")?.saves ?? null; } catch { aside = null; }
    if (aside !== "none" && aside !== "kept") {
      // the browser's own list is still in place: aside with it, before anything is written over it
      if (!hasSaves(storage)) aside = "none";
      else aside = (await dbPut(ASIDE, Object.fromEntries(SAVES.map((k) => [k, storage.getItem(k)])), idb)) ? "kept" : null;
    }
    if (aside) carried = { ...carried, aside }; else { carried = null; kept = false; }
  }
  const saves = importSaves(sys, storage, { ...how, saves: carried });
  return { saves: carried ? saves : 0, of, kept };
}

// Remove: the loaded file out (removeImported) and, where its saves took the list's place, the browser's own list back. False when no file is
// loaded. Throws, with nothing changed, when the browser will not take its own list back.
export async function removeFile(storage = globalThis.localStorage, idb = globalThis.indexedDB) {
  let own = null;
  try { own = JSON.parse(storage.getItem(OWN) ?? "null"); } catch { /* not readable: nothing to put back */ }
  if (!own || typeof own !== "object") return false;
  if (own.saves === "none") for (const k of SAVES) storage.removeItem(k);
  else if (own.saves === "kept") {
    const mine = await dbGet(ASIDE, idb);
    // (not there to be read: the list stays as it is, since there is nothing to put in its place)
    if (isRecord(mine)) {
      const now = Object.fromEntries(SAVES.map((k) => [k, storage.getItem(k)]));
      const put = (from) => { for (const k of SAVES) storage.removeItem(k); for (const k of SAVES) if (typeof from[k] === "string") storage.setItem(k, from[k]); };
      try { put(mine); } catch (e) {
        try { put(now); } catch { /* as much of it as the browser takes */ }
        throw Error("This browser would not take your own saves back; nothing was changed.", { cause: e });
      }
    }
  }
  const done = removeImported(storage);
  await dbDrop(ASIDE, idb);
  return done;
}
