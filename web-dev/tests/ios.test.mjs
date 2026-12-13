// iOS app integration and bug-fix tests: apphost.js (tsukihime.ios + iosHost), update.js (langOnly mode),
// home.js / welcome.js (?resume + iOS PLAY tab), uifx.js (dustColours InvalidStateError guard), ui.js (after timer cleanup),
// and bridge.js (--unit safe-area scaling, two-stage WebGL recovery, CI autopilot).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { APP_HOSTS, appKind, connect } = await import("../../web/app/js/apphost.js");
const { checkUpdate, langPlan } = await import("../../web/app/js/update.js");
const { homeDue, tabsFor } = await import("../../web/app/js/home.js");
const { welcomeDue } = await import("../../web/app/js/welcome.js");
const { dustColours } = await import("../../web/app/js/uifx.js");
const { UI } = await import("../../web/app/js/ui.js");

const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

test("apphost.js recognises tsukihime.ios and bridges calls/events via iosHost", async () => {
  assert.equal(APP_HOSTS["tsukihime.ios"], "ios");
  assert.equal(appKind("tsukihime.ios"), "ios");
  const sent = [];
  const fakeWindow = {
    iosHost: {
      invoke(call, name, args) {
        sent.push({ call, name, args: JSON.parse(args) });
        if (name === "stage") {
          fakeWindow.appHostEvent(call, { done: 50, total: 100 });
          fakeWindow.appHostReply(call, true, { ok: true });
        } else if (name === "fail") {
          fakeWindow.appHostReply(call, false, "boom");
        } else {
          fakeWindow.appHostReply(call, true, { kind: "ios" });
        }
      },
    },
  };
  const host = connect(fakeWindow);
  assert.equal(host.kind, "ios");
  const info = await host.call("info");
  assert.deepEqual(info, { kind: "ios" });
  const events = [];
  const staged = await host.call("stage", { id: "a" }, (ev) => events.push(ev));
  assert.deepEqual(staged, { ok: true });
  assert.deepEqual(events, [{ done: 50, total: 100 }]);
  await assert.rejects(() => host.call("fail"), /boom/);
  assert.equal(sent.length, 3);
});

test("homeDue, welcomeDue, and tabsFor handle iOS and ?resume cleanly", () => {
  assert.equal(homeDue(new URLSearchParams("")), true);
  assert.equal(homeDue(new URLSearchParams("resume")), false);
  assert.equal(homeDue(new URLSearchParams("script=00_01")), false);
  assert.equal(welcomeDue(new URLSearchParams("resume")), false);

  const iosTabs = tabsFor("ios");
  assert.deepEqual(iosTabs.map((t) => t.plate), ["ABOUT", "SAVE DATA", "LANGUAGE", "EXTRAS", "PLAY"]);
  const play = iosTabs.at(-1);
  assert.equal(play.sections.length, 1, "iOS PLAY tab omits the arcueid.date app-update section");
  assert.equal(play.sections[0].head, "Play");
  assert.equal(tabsFor("android").at(-1).sections.length, 2, "Android PLAY tab keeps its Updates section");
});

test("update.js langOnly mode (iOS) never contacts network on startup and never touches web/app or base English assets", async () => {
  const fetched = [];
  const manifest = {
    format: 1,
    time: 1800000000,
    shell: 1,
    version: "abcdef123456",
    app: [["index.html", 100, "a".repeat(64)], ["js/apphost.js", 200, "b".repeat(64)]],
    assets: { md5: "1".repeat(32), size: 1000, path: "update/assets.txt" },
    langs: {
      ja: { md5: "2".repeat(32), size: 200, path: "update/lang-ja.txt" },
      pt: { md5: "3".repeat(32), size: 300, path: "update/lang-pt.txt" },
    },
  };
  const lists = {
    "update/lang-ja.txt": `${"4".repeat(32)} 10 ja/index.json\n${"5".repeat(32)} 500 ja/movie/prologue.mp4\n`,
    "update/lang-pt.txt": `${"6".repeat(32)} 12 pt/index.json\n${"7".repeat(32)} 40 pt/subs/prologue.json\n`,
  };
  let cur = null;
  const host = {
    async call(name, args = {}) {
      if (name === "info") return { kind: "ios", shell: 1, langOnly: true, update: { current: cur, rejected: [] } };
      if (name === "fetchText") {
        fetched.push(args.path);
        const base = args.path.split("?")[0];
        if (base === "update/app.json") return JSON.stringify(manifest);
        if (lists[base]) return lists[base];
        throw new Error(`unexpected fetch ${args.path}`);
      }
      throw new Error(`unexpected call ${name}`);
    },
  };

  // Without lang: immediately current with zero network fetches (and no bundled.json fetch)
  const startup = await checkUpdate(host, { local: () => { throw new Error("must not read bundled.json"); } });
  assert.equal(startup.state, "current");
  assert.deepEqual(fetched, []);

  // With lang="pt": fetches only pt + borrowed ja/movie/prologue.mp4, never web/app or base English assets
  const ptPlan = await langPlan(host, "pt", { local: () => { throw new Error("must not read bundled.json"); } });
  assert.equal(ptPlan.state, "update");
  assert.equal(ptPlan.newer, false);
  assert.deepEqual(ptPlan.files.map((f) => f.path).sort(), [
    "assets/ja/movie/prologue.mp4",
    "assets/pt/index.json",
    "assets/pt/subs/prologue.json",
  ]);
  assert.ok(ptPlan.files.every((f) => f.path.startsWith("assets/")), "only language assets");

  // Adding ja after pt preserves pt and adds ja without re-counting already-held ja/movie/prologue.mp4
  cur = ptPlan.meta;
  const jaPlan = await langPlan(host, "ja", { local: () => { throw new Error("must not read bundled.json"); } });
  assert.equal(jaPlan.state, "update");
  assert.equal(jaPlan.count, 1, "only ja/index.json still needs downloading");
  assert.equal(jaPlan.bytes, 10);
});

test("uifx.js dustColours handles zero-dimension images and WebKit InvalidStateError gracefully", () => {
  assert.equal(dustColours(null), null);
  assert.equal(dustColours({ naturalWidth: 0, naturalHeight: 0 }), null);
  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      createElement() {
        return {
          width: 0,
          height: 0,
          getContext() {
            return {
              drawImage() {},
              getImageData() { throw new DOMException("The object is in an invalid state.", "InvalidStateError"); },
            };
          },
        };
      },
    };
    assert.equal(dustColours({ naturalWidth: 64, naturalHeight: 64 }), null);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("ui.js after() cancels its fallback timer on stopFx() so closed screens cannot fire into the next screen", async () => {
  const ui = Object.create(UI.prototype);
  ui.animate = () => {};   // simulate mocked rig / paused rAF
  let fired = 0;
  ui.after(1, () => { fired++; });
  ui.stopFx();
  // Simulate a new screen opening right away so this.fx is non-empty again
  ui.fx = [() => {}];
  await new Promise((res) => setTimeout(res, 480));
  assert.equal(fired, 0, "stopped screen's after() callback must never fire into the next screen");
});

test("iOS bridge.js and Swift shell wire iosHost, fitPage safe area, two-stage WebGL restore, and opening-page autopilot", () => {
  const bridge = read("web-dev/ios/App/Web/bridge.js");
  assert.match(bridge, /window\.iosHost\s*=\s*\{/);
  assert.match(bridge, /calc\(\$\{v\}px \* var\(--unit, 1\)\)/);
  assert.match(bridge, /webglcontextrestored/);
  assert.match(bridge, /document\.querySelector\("\.hm-page"\)/);

  const gvc = read("web-dev/ios/App/Sources/GameViewController.swift");
  assert.match(gvc, /snapshotTimer\?\.invalidate\(\)/);
  assert.match(gvc, /UIDocumentPickerViewController\(forExporting:/);
  assert.match(gvc, /installUserScripts\(on:/);

  const dl = read("web-dev/ios/App/Sources/AssetDownloader.swift");
  assert.match(dl, /self\.session\?\.finishTasksAndInvalidate\(\)/);

  const sh = read("web-dev/ios/App/Sources/SchemeHandler.swift");
  assert.match(sh, /av1Lock/);
  assert.match(sh, /reporter\?\.invalidate\(\)/);
  assert.match(sh, /LangPacks\.shared\.file\(for:/);
});
