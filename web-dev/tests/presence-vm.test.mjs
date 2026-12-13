// Discord Rich Presence over the port's own engine: the real VM, the real script indices and the story's own F058/F053
// flags. The page's route wish (presence.js) is read through createPresence, as main.js reads it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = path.join(ROOT, "web");
const INDEX = path.join(WEB, "assets/scripts/index.json");
const haveScripts = existsSync(INDEX);

// ---- a browser with nothing drawn or heard ----
const element = () => ({
  innerHTML: "", textContent: "", style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, append() {}, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => [],
});
const memory = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
globalThis.document = { hidden: false, getElementById: element, createElement: element, querySelector: element,
  querySelectorAll: () => [], body: element(), documentElement: element(), addEventListener() {} };
globalThis.localStorage = memory();
globalThis.sessionStorage = memory();
globalThis.window = globalThis;
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 0);
const files = new Map();
globalThis.fetch = async (url) => {
  const file = path.join(WEB, String(url).split("?")[0]);
  if (!files.has(file)) files.set(file, existsSync(file) ? readFileSync(file, "utf8") : null);
  const body = files.get(file);
  return { ok: body !== null, status: body === null ? 404 : 200, json: async () => JSON.parse(body), text: async () => body };
};

const { VM } = await import("../../web/app/js/vm.js");
const { createPresence, ARCUEID, CIEL } = await import("../../web/app/js/presence.js");

const noop = () => {};
const stub = (base) => new Proxy(base, {
  get(target, key) { if (key in target) return target[key]; if (typeof key === "symbol") return undefined; return noop; },
  set(target, key, value) { target[key] = value; return true; },
});

async function machine() {
  const text = stub({ typing: false, pageParts: [], intro: false, rate: 0, pagePending: false, closed: false, speed: 0,
    logged: 0, history: [], charFade: 0, clear() { this.pageParts = []; }, add: () => Promise.resolve(), continueMessage() {} });
  const audio = stub({ voicePlaying: false, voices: null, seLoops: {}, musicLoops: {}, table: null, ctx: null, vol: { bgm: 1 },
    snapshot: () => ({}), voiceDone: () => Promise.resolve(), restore() {}, stopVoice() {}, playVoice() {} });
  const gfx = stub({ load: async () => ({ tex: null, w: 2, h: 2, nw: 2, nh: 2 }), tex: new Map(), images: null, hazes: undefined,
    hazeTable: null, effects: null, focusLines: null, split: null, lines: null, shake: null, textShake: null, fade: null });
  const vm = new VM({ gfx, text, audio });
  await vm.init();
  vm.skip = false;
  vm.skipPaced = false;
  vm.fastForwardRead = false;
  vm.onChoice = async () => 0;
  vm.onConfirm = async () => true;
  vm.onEnd = () => {};
  return vm;
}

function presenceFor(vm, sent) {
  const presence = createPresence({
    vm, storage: memory(), now: () => 1_700_000_000_000, hidden: () => false, flushMs: 1e9,
    send: (activity) => { if (activity) sent.push(activity); },
  });
  presence.setEnabled(true);
  return presence;
}

const details = (sent) => sent.map((activity) => activity.details);

test("real VM: 125 sends Ciel before its F053 write and Arcueid after", { skip: !haveScripts && "scripts are not built" }, async () => {
  const vm = await machine();
  vm.vars = { F058: 1, F053: 0 };
  const sent = [];
  const presence = presenceFor(vm, sent);
  vm.paused = true;
  let flagSet;
  const wrote = new Promise((resolve) => { flagSet = resolve; });
  const wkst = vm.op_WKST.bind(vm);
  vm.op_WKST = function (key, cmp, value) {
    const result = wkst(key, cmp, value);
    if (key === "F053" && value === "2") { this.paused = true; flagSet(); }
    return result;
  };
  await vm.start(125);
  assert.equal(vm.script.name, "05_00_ARC05_3_2");
  assert.equal(vm.vars.F053, 0, "the wrong branch is entered before F053 is written");
  presence.refresh();
  assert.deepEqual(details(sent), [CIEL], "F058=1 with F053=0 is Ciel's route");
  vm.resume();
  await wrote;
  assert.equal(vm.vars.F053, 2);
  presence.refresh();
  assert.deepEqual(details(sent), [CIEL, ARCUEID], "the wrong branch turns Arcueid's when F053=2");
  vm.stop();
  presence.setEnabled(false);
});

test("real VM: loading 173 with F058=1 is Ciel at F053=1 and Arcueid at F053=2", { skip: !haveScripts && "scripts are not built" }, async () => {
  const vm = await machine();
  await vm.enter(173);
  vm.vars = { F058: 1, F053: 1 };
  const ciel = vm.snapshot();
  vm.vars.F053 = 2;
  const arc = vm.snapshot();
  const sent = [];
  const presence = presenceFor(vm, sent);
  await vm.restore(ciel);
  assert.equal(vm.script.name, "06_00_ARC06_1_3");
  assert.equal(vm.scriptIndex, 173);
  assert.equal(vm.vars.F053, 1);
  presence.refresh();
  assert.deepEqual(details(sent), [CIEL]);
  await vm.restore(arc);
  assert.equal(vm.script.name, "06_00_ARC06_1_3");
  assert.equal(vm.scriptIndex, 173);
  assert.equal(vm.vars.F053, 2);
  presence.refresh();
  assert.deepEqual(details(sent), [CIEL, ARCUEID]);
  vm.stop();
  presence.setEnabled(false);
});

test("real VM: a load from 125 to 142 changes Arcueid to Ciel under F058=1", { skip: !haveScripts && "scripts are not built" }, async () => {
  const vm = await machine();
  await vm.enter(125);
  vm.vars = { F058: 1, F053: 2 };
  const arc = vm.snapshot();
  await vm.enter(142);
  vm.vars = { F058: 1, F053: 0 };
  const ciel = vm.snapshot();
  const sent = [];
  const presence = presenceFor(vm, sent);
  await vm.restore(arc);
  assert.equal(vm.script.name, "05_00_ARC05_3_2");
  assert.equal(vm.scriptIndex, 125);
  presence.refresh();
  assert.deepEqual(details(sent), [ARCUEID]);
  await vm.restore(ciel);
  assert.equal(vm.script.name, "05_01_CIEL05_1");
  assert.equal(vm.scriptIndex, 142);
  presence.refresh();
  assert.deepEqual(details(sent), [ARCUEID, CIEL], "F053=0 falls back to F058=1, which is Ciel's route");
  vm.stop();
  presence.setEnabled(false);
});

test("real VM: 113, 114, 142 and 146 are Arcueid's under F058=0", { skip: !haveScripts && "scripts are not built" }, async () => {
  const vm = await machine();
  vm.vars = { F058: 0, F053: 1 };
  const sent = [];
  const presence = presenceFor(vm, sent);
  vm.running = true;
  for (const [index, name] of [[113, "04_01_CIEL04_5_1"], [114, "04_01_CIEL04_6_2"],
    [142, "05_01_CIEL05_1"], [146, "05_01_CIEL05_1DASH"]]) {
    await vm.enter(index);
    assert.equal(vm.script.name, name);
    presence.refresh({ force: true });
    assert.equal(sent.at(-1).details, ARCUEID, `${name} belongs to Arcueid's route under F058=0`);
  }
  vm.running = false;
  presence.setEnabled(false);
});
