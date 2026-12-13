// The opening page (web/app/js/home.js): it shows for everyone on every visit, its six tabs, where their links lead, and that the game starts from PLAY ONLINE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TOUCH } from "../../web/app/js/touch.js";

const { homeDue, TABS, ABOUT, PLAY, SAVE, NONE, NONE_LINE, GITHUB, APK, DESKTOP } = await import("../../web/app/js/home.js");
const { SECTIONS } = await import("../../web/app/js/welcome.js");
const source = (name) => readFileSync(new URL(`../../web/app/${name}`, import.meta.url), "utf8");
const q = (s) => new URLSearchParams(s);
const blocks = (k) => TABS[k].sections.flatMap((s) => s.blocks);

test("it opens for everyone, on every visit and every address, the local server included", () => {
  for (const host of ["arcueid.date", "tsukirebuild.pages.dev", "localhost", "127.0.0.1"]) {
    for (const s of ["", "mute", "play", "welcome", "home"]) assert.equal(homeDue(q(s), host), true, `${host} ?${s}`);
  }
});

test("only an address for a scene goes past it; the Android and desktop apps open on it too (app-update.test.mjs has their page)", () => {
  assert.equal(homeDue(q("")), true);
  assert.doesNotMatch(source("js/home.js"), /hostname/, "the page is not skipped by where it is served from");
  for (const s of ["script=00_02", "script=89&pc=500", "script=04_00_ARC04_3&label=LBL_008&mute"]) assert.equal(homeDue(q(s)), false, s);
});

test("six tabs: ABOUT, DOWNLOAD, SAVE DATA, LANGUAGE, EXTRAS, PLAY ONLINE, each a page of its own", () => {
  assert.deepEqual(TABS.map((t) => t.plate), ["ABOUT", "DOWNLOAD", "SAVE DATA", "LANGUAGE", "EXTRAS", "PLAY ONLINE"]);
  assert.equal(ABOUT, 0);
  assert.equal(SAVE, 2);
  assert.equal(PLAY, 5);
  assert.equal(TABS[ABOUT].sections.length, SECTIONS.length + 1, "everything the first-visit page said, and the source's section (what was GITHUB, 2026-11-16)");
  for (const k of [SAVE, 3, PLAY]) assert.equal(TABS[k].sections.length, 1, TABS[k].plate);
  assert.deepEqual(TABS[1].sections.map((s) => s.head), ["Download the game", "Windows", "Android", "macOS and Linux"], "what the app is, the two downloads, then how the other two are built");
  assert.deepEqual(TABS[4].sections.map((s) => s.head), ["Kagetsu Tohya", "Melty Blood Re·ACT", "Melty Blood Act Cadenza Ver.B"], "a game a section");
});

test("ABOUT's source section links the repository, DOWNLOAD's the four apps, PLAY ONLINE's has the prompt that starts the game", () => {
  const source = TABS[ABOUT].sections.find((s) => s.head === "The source, on GitHub");
  const repo = source.blocks.find((b) => b[0] === "link");
  assert.equal(repo[2], GITHUB);
  assert.match(GITHUB, /^https:\/\/github\.com\/waifwu\/TsukiREbuild$/);
  assert.equal(repo[3], undefined, "a page in a new tab, not a download");
  // Windows and Android end in their own download, saved under the file's name; macOS and Linux have the steps to build the app, and a link to how
  const links = TABS[1].sections.map((s) => s.blocks.filter((b) => b[0] === "link").map((b) => b.slice(2)));
  assert.deepEqual(links, [[], [["/desktop/Tsukihime-win-x64.zip", "Tsukihime-win-x64.zip"]], [["/android/tsukihime.apk", "Tsukihime.apk"]],
    [["https://github.com/waifwu/TsukiREbuild/tree/main/web-dev/desktop"]]]);
  for (const s of TABS[1].sections.slice(1)) {
    assert.equal(s.blocks.at(-1)[0], "link", s.head);
    const rows = s.blocks.find((b) => b[0] === "rows")[1].map((r) => r[0]);
    assert.equal(rows[0], "Needs", s.head);
    assert.equal(rows.length, 4, `${s.head}: what it needs and three steps`);
  }
  for (const s of TABS[1].sections.slice(1, 3)) assert.match(s.blocks.at(-1)[1], / {2}·  \d\.\d GB$/, `${s.head}: the link says the size`);
  const build = JSON.stringify(TABS[1].sections[3].blocks);
  for (const word of ["git clone --depth 1 https://github.com/waifwu/TsukiREbuild", "web-dev/desktop/build.sh mac", "web-dev/desktop/build.sh linux", "Tsukihime-mac-universal.dmg", "Tsukihime-linux-x86_64.AppImage"]) assert.ok(build.includes(word), word);
  assert.equal(DESKTOP.size, "2.9 GB", "the 2,885,645,007-byte zip (2026-11-13)");
  assert.equal(APK.size, "2.8 GB", "the 2,801,384,376-byte APK (2026-11-13)");
  assert.ok(blocks(PLAY).some((b) => b[0] === "press"));
  for (const k of [0, 1, SAVE, 3, 4]) assert.ok(!blocks(k).some((b) => b[0] === "press"), `${TABS[k].plate}: only PLAY ONLINE starts the game`);
});

test("it opens with no tab chosen and no plate lit, so a stray tap starts nothing; on PLAY ONLINE's page a choice or a click starts the game", () => {
  const home = source("js/home.js"), main = source("js/main.js");
  assert.match(main, /if \(homeDue\(q\)\) await openHome\(ui, \{ started: gameStarted \}\);/);
  assert.match(home, /show\(NONE\);\n    ui\.sel = NONE;/);
  assert.equal(NONE, -1);
  assert.match(NONE_LINE, /ABOUT, DOWNLOAD, SAVE DATA, LANGUAGE, EXTRAS, or PLAY ONLINE/);
  assert.match(home, /if \(tab === PLAY && !e\.target\.closest\("a, \.hm-lang, \.hm-update"\)\) start\(\);/, "taps start the game only on PLAY ONLINE's page");
  assert.match(home, /if \(i === PLAY && tab === PLAY\) \{ start\(\); return; \}/);
  assert.match(home, /list\.addEventListener\("click", \(e\) => \{ if \(tab === PLAY && !e\.target\.closest\("a, \.hm-lang, \.hm-update"\)\) start\(\); \}\);/);   // (not a link, nor the language's plates, nor the app's update plate)
  assert.match(home, /if \(leaving \|\| tab !== PLAY\) return;/, "nothing else starts it");
  assert.ok(main.indexOf("preload.startup(") < main.indexOf("await openHome(ui"), "the game loads while the page is open");
});

test("built from the game's art: the panel's strip and plates, Config's panel, the title's picture and its PRESS ANY BUTTON with the title's pulse", () => {
  const home = source("js/home.js");
  for (const art of ["MODEPNL_PARTS_JA/modepanel_window", "CONF_PARTS_JA/config_innerbg", "TITLE_PARTS_JA/title_bg1", "TITLE_PARTS_JA/press_start"]) assert.ok(home.includes(art), art);
  assert.match(home, /quickBarArt\(TABS\.map/);
  assert.match(home, /pulse = pressPulse\(pulse, dt\);/);
  assert.match(source("style.css"), /\.hm-press \{[^}]*TITLE_PARTS_JA\/press_start\.webp/);
});

test("on a phone held upright the opening page has a layout of its own and no rotate screen; that comes only once PLAY ONLINE has started the game", () => {
  const touch = source("js/touch.js"), main = source("js/main.js"), home = source("js/home.js"), css = source("touch.css");
  assert.match(touch, /hold\(h > w && !touch\.upright\?\.\(\)\);/, "no rotate screen while the opening page is up");
  assert.match(touch, /touch\.uprightNow = \(\) => !!touch\.upright\?\.\(\) && win\.innerHeight > win\.innerWidth;/);
  assert.match(touch, /root\.classList\.toggle\("upright", up\);/);
  assert.match(touch, /stage\.style\.width = `\$\{T\.homeUpright\.w\}px`;/, "the stage 1080 wide and as tall as the window");
  assert.match(touch, /stage\.style\.width = stage\.style\.height = "";/, "and the game's own again after");
  assert.match(main, /let homeUp = fullHeld;/);
  assert.match(main, /touch\.upright = \(\) => homeUp;/);
  assert.match(main, /homeUp = false;\n  touch\.reorient\?\.\(\);[^\n]*\n  fitStage\(\);/, "the rotate screen once the page has gone");
  // by touch the six plates are three over three, each row centred, on the game's stage and on the upright one
  assert.match(home, /const L = upright\(\) \? TOUCH\.homeUpright : LAND, \[row, count\] = rowOf\(L, i\);/);
  assert.match(home, /const LAND = TABS\.length <= TOUCH\.homeRow\.cols \? TOUCH\.homeRow : TOUCH\.home;/, "(the site's six do not fit one row)");
  assert.match(home, /return \[Math\.round\(\(L\.w - \(L\.pitch \* \(count - 1\) \+ shown\)\) \/ 2\) \+ \(i % L\.cols\) \* L\.pitch, L\.y \+ row \* L\.rowPitch\];/);
  const shown = TOUCH.bar.w * TOUCH.bar.scale, tall = TOUCH.bar.h * TOUCH.bar.scale;
  for (const L of [TOUCH.home, TOUCH.homeUpright]) {
    assert.equal(L.cols, 3, "ABOUT, DOWNLOAD, SAVE DATA over LANGUAGE, EXTRAS, PLAY ONLINE");
    assert.equal(Math.ceil(TABS.length / L.cols), 2);
    assert.ok(L.pitch > shown, "no plate over the next");
    assert.ok(L.pitch * (L.cols - 1) + shown <= L.w, "a row inside the stage");
    assert.ok(L.rowPitch > tall && L.y + L.rowPitch + tall <= L.height, "the two rows inside the strip");
  }
  assert.match(home, /addEventListener\("resize", place\);/, "laid out again when the phone is turned");
  assert.match(css, /html\.touch\.upright \.hm-scroll \{ left: 40px; top: 262px; width: 1000px; height: calc\(100% - 262px\); \}/);
  assert.match(css, /border-image: url\("\/assets\/ui\/MODEPNL_PARTS_JA\/modepanel_window\.webp"\) 0 40 8 40 fill stretch;/, "the game's strip, its ends kept");
});

test("PLAY ONLINE opens on the hardware acceleration notice, with each browser's setting, only where acceleration is off or can't be told to be on", async () => {
  const { TABS, PLAY, GPU_NOTICE, SOFTWARE_GL, HIDDEN_GL } = await import("../../web/app/js/home.js");
  const h = source("js/home.js");
  assert.deepEqual(TABS[PLAY].sections[0].blocks[0], ["gpu"]);
  assert.match(GPU_NOTICE.head, /hardware acceleration/);
  assert.deepEqual(GPU_NOTICE.rows.map((r) => r[0]), ["Chrome", "Edge", "Firefox", "Brave"]);
  for (const n of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)", "llvmpipe (LLVM 15.0.7, 256 bits)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)"]) assert.ok(SOFTWARE_GL.test(n), n);
  for (const n of ["", "WebKit WebGL", "Mozilla", "Generic Renderer"]) assert.ok(HIDDEN_GL.test(n) && !SOFTWARE_GL.test(n), n);
  for (const n of ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "Apple GPU", "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Adreno (TM) 740"]) assert.ok(!SOFTWARE_GL.test(n) && !HIDDEN_GL.test(n), n);
  assert.match(h, /getContext\("webgl2", \{ failIfMajorPerformanceCaveat: true \}\)/);
  assert.match(h, /s\.blocks\.filter\(\(b\) => \(b\[0\] !== "gpu" \|\| accel !== "on"\) && !\(T && b === FULL_KEY_LINE\)\)/, "left out where it is on (and the F key's line by touch)");
  assert.match(h, /if \(accel === "off"\) box\.append/, "says it is off only where it is");
});

test("with no WebGL 2 at all the page says so, with how to turn it on, instead of staying black", async () => {
  const { NO_GL, GPU_NOTICE } = await import("../../web/app/js/home.js");
  const main = source("js/main.js");
  assert.match(NO_GL.head, /WebGL 2/);
  assert.deepEqual(NO_GL.rows.slice(0, GPU_NOTICE.rows.length), GPU_NOTICE.rows, "each browser's setting first");
  assert.ok(NO_GL.rows.some((r) => /brave:\/\/gpu/.test(r[1])) && NO_GL.rows.some((r) => /Override software rendering list/.test(r[1])), "how to check, and the blocklist");
  assert.match(main, /try \{ return new Renderer\(\$\("gl"\)\); \} catch \(e\) \{ showNoGl\(\$\("ui"\)\); throw e; \}/, "shown where the renderer can't start");
});

test("EXTRAS (the user, 2026-12-01): before PLAY ONLINE, Kagetsu Tohya, Melty Blood Re·ACT and (2026-12-05) Act Cadenza Ver.B, each with its title in its colour, a PLAY ONLINE plate of the panel's in its colour that opens its site (no address under it)", async () => {
  const { EXTRA_PLATES, tintPlate, tabsFor } = await import("../../web/app/js/home.js");
  const k = TABS.findIndex((t) => t.plate === "EXTRAS");
  assert.equal(k, PLAY - 1, "the tab just before PLAY ONLINE");
  assert.deepEqual(EXTRA_PLATES.map((e) => [e.plate, e.name, e.href, e.wider]), [["PLAY ONLINE", "Kagetsu Tohya", "https://kagetsu.pages.dev/", 0], ["PLAY ONLINE", "Melty Blood Re·ACT", "https://meltyreact.pages.dev/", 0], ["PLAY ONLINE", "Melty Blood Act Cadenza Ver.B", "https://cadenza.arcueid.date/", 0]], "the top row's plate and word");
  TABS[k].sections.forEach((s, n) => {
    const kinds = s.blocks.map((b) => (Array.isArray(b) ? b[0] : "text"));
    // (Kagetsu's second line names the original game with its year, a link to a site where it is read: the user, 2026-12-03)
    assert.deepEqual(kinds, ["text", n ? "text" : "linked", "text", "extra"], `${s.head}: three lines and the plate`);
    assert.equal(s.head, EXTRA_PLATES[n].name);
    assert.equal(s.cls, ["hm-kagetsu", "hm-melty", "hm-cadenza"][n], "the title in its game's colour");
    assert.deepEqual(s.blocks[3], ["extra", n]);
  });
  for (const app of ["android", "desktop"]) assert.equal(tabsFor(app).at(-2), TABS[k], `${app}: the same tab, before PLAY`);
  assert.deepEqual(TABS[k].sections[0].blocks[1], ["linked", "A new story with Tsukihime's cast, best read after finishing [[Tsukihime (2000)]].", "https://www.readtsukihi.me/"], "the original game, with its year, the link");
  const { tr } = await import("../../web/app/js/sitewords.js");
  for (const lang of ["ja", "zh", "pt", "ru"]) assert.match(tr(TABS[k].sections[0].blocks[1][1], lang), /^[^\[\]]+\[\[[^\[\]]*2000[^\[\]]*\]\][^\[\]]+$/, `${lang}: one link among its words, the year in it`);
  const css = source("style.css");
  assert.match(css, /\.wl-text \.hm-kagetsu h2 \{ color: #f4cf7c; text-shadow: [^}]*rgba\(233, 164, 64, \.55\)/, "Kagetsu's gold, its amber outermost");
  assert.match(css, /\.wl-text \.hm-melty h2 \{ color: #ff4a62; text-shadow: [^}]*rgba\(255, 42, 70, \.8\)/, "Melty's red");
  assert.match(css, /\.wl-text \.hm-cadenza h2 \{ color: #6aa2ff; text-shadow: [^}]*rgba\(59, 130, 255, \.8\)/, "Act Cadenza's blue (its site's #3b82ff the glow)");
  assert.match(source("js/home.js"), /const part = el\("div", s\.cls \? `hm-part \$\{s\.cls\}` : "hm-part"\);/);
  const home = source("js/home.js");
  // the plates: the panel's own art (quickBarArt), recoloured; the top row stays the panel's blue
  assert.match(home, /quickBarArt\(TABS\.map\(\(t\) => \(\{ label: tr\(t\.plate\) \}\)\), P\)/, "the tabs' sheet is drawn with no recolour");
  assert.match(home, /quickBarArt\(\[\{ label: tr\(e\.plate\) \}\], \{ w: P\.w \+ e\.wider, h: P\.h \}, tintPlate\(e\.tint\)\)/);
  // lit as the panel's plates are: a ButtonState stepped with theirs, the bright row with its additive flash, the pressed row for 10 frames
  assert.match(home, /b\.addEventListener\("click", \(ev\) => \{ ev\.stopPropagation\(\); if \(leaving\) return; x\.st\.pressFor\(10\); openSite\(e\.href\); \}\);/);
  assert.match(home, /const lit = el\("div", "sp fx-add"\);/);
  assert.match(home, /x\.st\.step\(dt, x\.hover\);\n\s*const row = x\.st\.state === 4 \? 3 : x\.hover \? 2 : 1;/);
  assert.match(home, /x\.lit\.style\.opacity = String\(x\.art \? x\.st\.flash : 0\);/);
  assert.match(home, /stepExtras\(dt\);/, "stepped each frame with the panel's");
  assert.match(home, /globalThis\.open\(href, "_blank", "noopener"\);/, "opened within the click, so no popup blocker takes it");
  assert.match(home, /if \(HOST\) \{ HOST\.call\("open", \{ url: href \}\)/, "(in an app, in the system's browser)");
  // the colour: the art's blue goes to the game's hue, grey stays grey, and the coloured body is made less clear
  const hueOf = ([r, g, b]) => { const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min; let h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4; h *= 60; return h < 0 ? h + 360 : h; };
  const px = [24, 194, 255, 136, 128, 128, 128, 200, 0, 29, 73, 97, 110, 195, 255, 20];   // the hover row's blue, a grey, the normal row's edge, the faint glow round a plate
  for (const [e, lo, hi] of [[EXTRA_PLATES[0], 30, 55], [EXTRA_PLATES[1], 340, 360], [EXTRA_PLATES[2], 208, 232]]) {
    const d = new Uint8ClampedArray(px);
    tintPlate(e.tint)(d);
    for (const at of [0, 8, 12]) { const h = hueOf([d[at], d[at + 1], d[at + 2]]); assert.ok(h >= lo && h <= hi, `${e.plate}: hue ${h.toFixed(0)}`); }
    assert.deepEqual([...d.slice(4, 8)], [128, 128, 128, 200], "grey is left as it is");
    assert.ok(d[3] > 136 && d[11] > 97, `${e.plate}: the coloured body less clear (${d[3]}, ${d[11]})`);
    assert.ok(d[15] < 64 && d[15] < d[11], `${e.plate}: the faint glow stays fainter than the plate (${d[15]})`);
  }
});
