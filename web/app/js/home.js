// home.js - the page the game opens on: six tabs on the game's own panel, ABOUT (what this project is and how it was made, welcome.js, and where its source
// is), DOWNLOAD (the game as an app: Windows and Android to download, macOS and Linux to build), SAVE DATA (the browser's saves to and from the game's own
// save file, savefile.js), LANGUAGE (the game's language, and English's two translations), EXTRAS (three more games' sites, EXTRA_PLATES) and PLAY ONLINE, whose PRESS ANY BUTTON starts the game; that
// press is also the click a browser wants before it plays sound. Its words are in the language the game is in (lang.js UILANG): English, or Japanese or
// Chinese from sitewords.js, where the English below is looked up as it is drawn.
// Built as the quick bar is (ui.js buildPanel), from the game's art: the mode panel's strip with its plates relettered (six on the site, four in the
// apps), the title's picture under the system menu's sky, Config's inner panel, the game's scroll bar and help band, and the title's own prompt.
// It opens on every visit, for everyone, with no tab chosen and no plate lit: the column holds only the game's logo and a line naming the plates, so
// a stray tap starts nothing. Not where the address asks for a scene (?script, for tests and the scene links in ABOUT's Extras).
// The Android and desktop apps (web-dev/android, web-dev/desktop) open on it too, with five tabs (tabsFor): ABOUT, SAVE DATA, LANGUAGE, EXTRAS and PLAY, the
// site's PLAY ONLINE under the app's name for it. There is no DOWNLOAD there (it is the download). LANGUAGE has the site's four language plates, but the
// apps are built in English: Japanese's, Chinese's and Portuguese's files are downloaded the first time one is chosen, after asking (update.js langPlan); and PLAY's
// page has the app's updates (update.js). What a browser does for the page the app does through apphost.js: Export's file goes where the player
// chooses, and a link opens in the system's browser.
import { sprite, quickBarArt, panelBack } from "./ui.js";
import { TOUCH, appleTouch } from "./touch.js";
import { MEDIA_TEXT, mediaLine, moviesPlay, soundPlays } from "./formats.js";
import { ButtonState, pressPulse } from "./uifx.js";
import { SECTIONS, TOUCH_INTRO, blockEl } from "./welcome.js";
import { ENGLISH, LANG, UILANG, asset, chooseEnglish, chooseLang } from "./lang.js";
import { LANGUAGE_TABLE, downloadNoteOf, gatedOf, platesOf, rowsOf, startLinesOf } from "./languages.js";
import { tr, trBlock, localize } from "./sitewords.js";
import { FILE_NAME, NOTE, dropBase, exportFile, hasImported, importFile, keepBase, loadBase, loadedData, readSaves, removeFile } from "./savefile.js";
import { GAME } from "./gamesave.js";
import { fullSaveFile } from "./fullsave.js";
import { arcSaveFile } from "./arcsave.js";
import { APP, HOST, toBase64 } from "./apphost.js";
import { DOWNLOAD_PAGE, LANG_DIRS, LANG_NAMES, UPDATED, UPDATE_TEXT, checkUpdate, hasLang, langPlan, runUpdate } from "./update.js";

export const GITHUB = "https://github.com/waifwu/TsukiREbuild";
// The downloads: the whole game as an app that needs no connection (web-dev/android, web-dev/desktop), with the size each system shows for its file.
export const APK = { href: "/android/tsukihime.apk", file: "Tsukihime.apk", size: "2.8 GB" };
export const DESKTOP = { href: "/desktop/Tsukihime-win-x64.zip", file: "Tsukihime-win-x64.zip", size: "2.9 GB" };   // Windows; macOS and Linux are built from the source
const download = (d) => ["link", `${d.file}  ·  ${d.size}`, d.href, d.file];
const PLATE = { w: 220, h: 62, pitch: 221, y: 29 };                       // the game's panel plates, at their size and pitch (ui.js QUICK_BAR)
const FADE = { in: 0.024, out: 0.02, to: 1.2 };                          // Config's fade in, and the title's black as it leaves
const PRESS = { w: 472, h: 88 };                                          // the title's prompt (TITLE_PARTS_JA/press_start), at its size
const ART = ["TITLE_PARTS_JA/title_bg1", "TITLE_PARTS_JA/title_titlelog", "TITLE_PARTS_JA/press_start", "DISP_PARTS_JA/menuBG01_upscale", "DIALOG_PARTS_JA/dialog_BG",
  "CONF_PARTS_JA/config_innerbg", "MODEPNL_PARTS_JA/modepanel_window", "MENU_PARTS_JA/underline"];

export function homeDue(query) {
  return !query.has("script") && !query.has("resume");
}

// The tabs: a plate, and the sections its page shows, each a heading and blocks as welcome.js draws them, plus ["link", text, address, file name if a
// download], ["data"], what the browser holds now, ["saves"], SAVE DATA's plates, ["lang"], the language's plates, ["langnow"], the line on PLAY
// naming the language the game starts in, ["update"], the app's updates, ["media"], PLAY's lines in red where the browser can't play the game's sound or its
// movies (formats.js), and ["press"], the prompt that starts the game.
// The site's PLAY ONLINE only (the apps have no browser full screen to leave), and not by touch, where there is no F key.
const FULL_KEY_LINE = "Press F to exit fullscreen.";
// PLAY ONLINE's line for everyone; on an iPhone or an iPad its own (formats.js MEDIA_TEXT.playApple), where every browser is Safari's WebKit.
const PLAY_LINE = "Plays in Chrome or Firefox, on a computer, phone or tablet. Saves and progress stay in this browser.";
// Where the source is: what was the GITHUB tab, in ABOUT since 2026-11-16 (the user: "put everything from Github Tab in About"), after its first section.
const SOURCE = { head: "The source, on GitHub", blocks: [
    "Everything this was made with is in one repository: the engine rewritten in JavaScript and WebGL2, the tools that turned the game's files into what this page plays, the tests, and the notes on how each part was checked against the game itself.",
    ["rows", [
      ["web/app", "The game: its engine, its interface and its styles."],
      ["web/server.py", "Plays it on your own computer, with nothing to install: python3 web/server.py, then open localhost:8765. The game's own files are not in the repository; python3 web-dev/tools/fetch_assets.py brings them from this site, once."],
      ["web-dev/tools", "The conversions from a game dump, and the checks on what they made."],
      ["web-dev/tests", "The automated tests: node --test web-dev/tests/*.test.mjs"],
      ["web-dev/audit", "The map of all 5,984 functions in the game's executable, and what is left to do."],
      ["web-dev/android", "The Android app, and how it is built."],
      ["web-dev/desktop", "The Windows, macOS and Linux app, and how it is built."],
    ]],
    ["link", "github.com/waifwu/TsukiREbuild", GITHUB],
  ] };
const ABOUT_SECTIONS = SECTIONS.map(({ head, blocks }) => ({ head, blocks }));
ABOUT_SECTIONS.splice(1, 0, SOURCE);
// LANGUAGE: the three plates, and English's two translations under them while the game is in English (langBlock).
const LANGUAGE_TAB = { plate: "LANGUAGE", sections: [{ head: "Language", blocks: [["lang"]] }] };
// EXTRAS (the user, 2026-12-01), before PLAY ONLINE, and in the apps before PLAY ("Add this extras tab to android and desktop"): more games of the same world (three since 2026-12-05, the user: "add https://cadenza.arcueid.date/ in extras section"), each on a site of its own. A section a game:
// its title in the game's colour, with the glow the page's titles have in theirs (`cls`, style.css .hm-kagetsu / .hm-melty / .hm-cadenza), what it is, one of the
// panel's plates saying PLAY ONLINE that opens it (["extra", n]; no address under it: the user, "no need for those links when buttons do the
// same"). The plate is the panel's own, as the top row's, in the game's colour in place of the panel's blue (tint, tintPlate): Kagetsu Tohya's
// gold (#f4cf7c), Melty Blood Re·ACT's red (#ff2a46) and Act Cadenza's blue (#3b82ff, deeper than the panel's and not clear as it is), from those sites' own styles. (What each line says of its site is what that site has: Kagetsu's downloads, flowchart, guide and music player; Melty's two
// players, controller and on-screen pad; Cadenza's those, its phones as controllers, guide and music player. Its years are the arcade game's (2005) and Ver.B's Windows release's (2007; Ver.B's own arcade date is given differently by different sources, so it has none). Nothing of any story: the user, 2026-12-01, "youre giving spoilers".)
// The one address among the words (the user, 2026-12-03: "make this tsukihime into tsukihime(2001) and add a link", then "tsukihime was 2000"):
// the original game, named with its year, is a link to a site where it is read (["linked", words, address]: the words between [[ and ]] are the link).
export const EXTRA_PLATES = [
  { plate: "PLAY ONLINE", name: "Kagetsu Tohya", href: "https://kagetsu.pages.dev/", wider: 0, tint: { hue: 40, turn: 0.3, sat: 1, scale: 0.85, opaque: 1.6 } },
  { plate: "PLAY ONLINE", name: "Melty Blood Re·ACT", href: "https://meltyreact.pages.dev/", wider: 0, tint: { hue: 352, turn: 0.15, sat: 1.1, scale: 0.75, opaque: 1.6 } },
  { plate: "PLAY ONLINE", name: "Melty Blood Act Cadenza Ver.B", href: "https://cadenza.arcueid.date/", wider: 0, tint: { hue: 218, turn: 0.3, sat: 1.15, scale: 0.8, opaque: 1.6 } },
];
const EXTRAS_TAB = { plate: "EXTRAS", sections: [
  { head: "Kagetsu Tohya", cls: "hm-kagetsu", blocks: [
    "The original Tsukihime's fan disc, from 2001, played in the browser, and also available to download for Windows, macOS, Linux and Android.",
    ["linked", "A new story with Tsukihime's cast, best read after finishing [[Tsukihime (2000)]].", "https://www.readtsukihi.me/"],
    "The site has the story's flowchart, a guide to the choices for each ending, and a music player.",
    ["extra", 0]] },
  { head: "Melty Blood Re·ACT", cls: "hm-melty", blocks: [
    "The fighting game of Tsukihime's world, played in the browser.",
    "Made by French-Bread (then Watanabe Seisakujo) with TYPE-MOON; Re·ACT, from 2004, is its update, with more fighters.",
    "Played with a keyboard, a controller or the on-screen pad, by one player or two.",
    ["extra", 1]] },
  { head: "Melty Blood Act Cadenza Ver.B", cls: "hm-cadenza", blocks: [
    "Melty Blood's arcade version, played in the browser.",
    "Act Cadenza, made with Ecole Software, came to arcades in 2005; Ver.B, its update, came to Windows in 2007.",
    "Played with a keyboard, a controller, the on-screen pad or phones as controllers, by one player or two. The site has a guide to the basics and a music player.",
    ["extra", 2]] },
] };
// The panel's plate art (quickBarArt's sheet, as RGBA) moved from its blue to another colour: each pixel's hue from the art's blue band (cyan in the
// pressed row, blue under the pointer) to `hue`, the band's spread kept by `turn` so the pressed row stays the lighter; its saturation by `sat`; its
// lightness by `scale` as far as it is coloured (so the plate keeps its lit rim and darker middle, as the panel's own plates have them, and the words
// stay white), then drawn toward `light` as far as `pull` and its colour take it; and its opacity raised as far as `opaque` and its colour take it
// (the art is half clear, and its blue over the page's blue sky reads as blue; gold or red over it would read as grey or purple). Grey is left as it
// is: the plate's metal and its white words stay.
export function tintPlate({ hue, turn = 0.3, sat = 1, scale = 1, light = 0.5, pull = 0, opaque = 0 }) {
  return (d) => {
    for (let k = 0; k < d.length; k += 4) {
      if (!d[k + 3]) continue;
      const r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, c = max - min;
      if (c < 1 / 255) continue;
      const s = c / (1 - Math.abs(2 * l - 1));
      let h = (max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60;
      if (h < 0) h += 360;
      const h2 = (((hue + (205 - Math.max(170, Math.min(240, h))) * turn) % 360) + 360) % 360;
      const ls = Math.min(1, l * (1 - (1 - scale) * Math.min(1, 2 * c))), s2 = Math.min(1, s * sat), l2 = ls + (light - ls) * Math.min(1, c * pull);
      const c2 = (1 - Math.abs(2 * l2 - 1)) * s2, x = c2 * (1 - Math.abs(((h2 / 60) % 2) - 1)), m = l2 - c2 / 2;
      const [r2, g2, b2] = h2 < 60 ? [c2, x, 0] : h2 < 120 ? [x, c2, 0] : h2 < 180 ? [0, c2, x] : h2 < 240 ? [0, x, c2] : h2 < 300 ? [x, 0, c2] : [c2, 0, x];
      d[k] = Math.round((r2 + m) * 255); d[k + 1] = Math.round((g2 + m) * 255); d[k + 2] = Math.round((b2 + m) * 255);
      // (the plate's body, not the faint glow round it, which would come out in specks)
      if (opaque) d[k + 3] = Math.round(d[k + 3] + (255 - d[k + 3]) * Math.min(1, c * opaque) * Math.min(1, d[k + 3] / 128));
    }
  };
}
// Export's row on SAVE DATA: what the file holds, and that the saves in it are this site's and its apps' to read.
const EXPORT_ROW = "Saves the settings and progress shown above as savedata000: the flowchart, the gallery, what has been read. The saves made here go in it too, for this site and its apps to load; the Switch game does not show them, and drops them from the file when it saves.";
const SITE_TABS = [
  { plate: "ABOUT", sections: ABOUT_SECTIONS },
  { plate: "DOWNLOAD", sections: [
    { head: "Download the game", blocks: [
      // the apps update themselves since 13 November 2026 (the APK and the Windows zip on R2 since 18:01 and 18:05 UTC); the earlier
      // builds opened on the game's title and have no updater, and the same app name and page address keep their saves
      ["note", "Downloaded the app before 13 November 2026? Please download it again: those first versions cannot update themselves. They open straight on the game's title, not on a page of tabs like this one. On Android, install the new one over the old one; on Windows, extract it and play from the new folder. Your saves stay."],
      "The whole game as an app that needs no connection: every picture, voice, song and movie is inside it, and nothing is fetched while you play. Windows and Android have a download here; for macOS and Linux the same app is built from the source, below.",
      ["facts", [[DESKTOP.size, "Windows"], [APK.size, "Android"], ["0", "connections needed"]]],
      "It is this site's game in a window of its own, opening on this page's ABOUT, SAVE DATA, LANGUAGE, EXTRAS and PLAY. It is in English; 日本語 and 中文 (about 100 MB) and PORTUGUÊS (about 200 MB) are downloaded inside it the first time they are chosen on LANGUAGE. Saves are kept in the app, apart from this site's, and stay when a newer version replaces it; SAVE DATA moves progress between the app and this site as a file. Leaving the app makes the automatic save, so you come back to where you were.",
      "The app keeps itself up to date: when it opens with a connection it looks here for a newer version, asks, and downloads only the files that changed, so a fix is not this download again.",
    ] },
    { head: "Windows", blocks: [
      ["rows", [
        ["Needs", "Windows 10 or newer, 64-bit."],
        ["1. Download", `${DESKTOP.file}, below.`],
        ["2. Extract", "Right-click the file and choose Extract All, into a folder of its own. There is nothing to install."],
        ["3. Play", "Open Tsukihime.exe in that folder. Windows may say it does not know the publisher: choose More info, then Run anyway."],
      ]],
      download(DESKTOP),
    ] },
    { head: "Android", blocks: [
      ["rows", [
        ["Needs", "Android 8 or newer. Its one permission is the internet, which it uses only to look for and download its updates from this site."],
        ["1. Download", `${APK.file}, below, on the phone itself. It is large, so Wi-Fi is best.`],
        ["2. Open it", "From the browser's downloads. Android asks whether that browser may install apps: allow it."],
        ["3. Install", "As much space again must be free while it installs. Afterwards the download can be deleted."],
      ]],
      "It plays in landscape, by touch, as this site does on a phone. Android's Back gesture does what the game's own Back button does.",
      download(APK),
    ] },
    { head: "macOS and Linux", blocks: [
      "There is no download for these yet. The app is the same one, built from the source; the game's own files are not in the repository, and one command fetches them from this site.",
      ["rows", [
        ["Needs", "Git, Python 3, Node.js with npm, and about 20 GB free while it builds. A Mac with macOS 13 or newer for the Mac app; the Linux one is for 64-bit (x86) systems."],
        ["1. Get the source", "git clone --depth 1 https://github.com/waifwu/TsukiREbuild, then in that folder: python3 web-dev/tools/fetch_assets.py, which downloads the game's files (2.8 GB)."],
        ["2. Build", "web-dev/desktop/build.sh mac, or web-dev/desktop/build.sh linux. The first run fetches Electron."],
        ["3. Play", "The app is in web-dev/desktop/out: Tsukihime-mac-universal.dmg (open it, drag Tsukihime to Applications), or Tsukihime-linux-x86_64.AppImage (chmod +x, then open it)."],
      ]],
      ["link", "How the desktop app is built", `${GITHUB}/tree/main/web-dev/desktop`],
    ] },
  ] },
  { plate: "SAVE DATA", sections: [{ head: "Your save data", blocks: [
    "Saves, settings and progress are kept in this browser: clearing the site's data removes them, and another browser or device starts with none.",
    "Export and Import use the Nintendo Switch game's own save format, the file savedata000: the original game reads what Export writes, and the Switch game's progress can be loaded here.",
    ["data"],
    ["saves"],
    ["rows", [
      ["Export", EXPORT_ROW],
      ["Import", "Loads the settings and progress of a savedata000 here, and the saves in a file exported from this site or its apps. A Switch game's own saves are not loaded. Your own settings and progress are put aside, not lost, and your saves with them when the file brings saves."],
      ["Remove", "Takes the imported file, the 100% save or the Ciel route save out again, and your own settings, progress and saves are back as they were."],
      ["100% save", "Loads a finished game's progress, with everything open. It warns and asks first; your own progress is put aside, and your settings stay."],
      ["Ciel route", "Loads a save in which Arcueid's route has been played to its end, which is what opens Ciel's route. It asks first; your own progress is put aside, and your settings stay."],
    ]],
  ] }] },
  LANGUAGE_TAB,
  EXTRAS_TAB,
  { plate: "PLAY ONLINE", sections: [{ head: "Play in the browser", blocks: [
    ["gpu"],
    PLAY_LINE,
    ["media"],
    FULL_KEY_LINE,
    ["langnow"],
    ["press"],
  ] }] },
];
// In the apps: ABOUT without its first notice (which browsers the site works in), SAVE DATA saying where the app keeps things, LANGUAGE and EXTRAS
// as on the site (EXTRAS' plates open the system's browser), and PLAY: everything is in the app, so its page has no notice about the browser's graphics setting; the language it starts in over the prompt, as on
// the site, and under it the app's updates (["update"], update.js).
const APP_TABS = [
  { plate: "ABOUT", sections: SITE_TABS[0].sections.map((s, n) => (n ? s : { head: s.head, blocks: s.blocks.filter((b) => b[0] !== "note" && b[0] !== "media") })) },
  { plate: "SAVE DATA", sections: [{ head: "Your save data", blocks: [
    "Saves, settings and progress are kept in this app, apart from the website's: removing the app, or clearing its data, removes them, and another device starts with none.",
    "Export and Import use the Nintendo Switch game's own save format, the file savedata000: the original game reads what Export writes, and the Switch game's progress can be loaded here. The website's SAVE DATA page reads and writes the same file, so progress and saves go between the two that way.",
    ...SITE_TABS[2].sections[0].blocks.slice(2),
  ] }] },
  LANGUAGE_TAB,
  EXTRAS_TAB,
  { plate: "PLAY", sections: [
    { head: "Play", blocks: [
      "Everything the game plays is inside this app: no connection is needed, and nothing is fetched while you play. Saves, settings and progress are kept in the app; SAVE DATA saves them as a file.",
      ["langnow"],
      ["press"],
    ] },
    { head: UPDATE_TEXT.head, blocks: [UPDATE_TEXT.what, ["update"]] },
  ] },
];
// The tabs: the site's six, or the app's five (on iOS, PLAY omits the arcueid.date self-update section because app updates ship as IPAs).
const IOS_TABS = APP_TABS.map((t) => (t.plate === "PLAY" ? { ...t, sections: t.sections.slice(0, 1) } : t));
export const tabsFor = (app) => (app === "ios" ? IOS_TABS : app ? APP_TABS : SITE_TABS);
export const TABS = tabsFor(APP);
// PLAY ONLINE's notice, first on its page: with the browser drawing on the processor instead of the graphics card the game stutters and its frame rate falls.
// Shown only where hardware acceleration is off or can't be told to be on (glAccel); the line that it is off only where it is. (On a phone or tablet the
// browser has no such setting, so the touch layer leaves it out.)
export const GPU_NOTICE = {
  head: "Stutters or a low frame rate? Turn on hardware acceleration",
  off: "This browser is drawing without your graphics card right now.",
  rows: [
    ["Chrome", "Settings › System › Use graphics acceleration when available, then Relaunch"],
    ["Edge", "Settings › System and performance › Use graphics acceleration when available, then Restart"],
    ["Firefox", "Settings › General › Performance: untick Use recommended performance settings, tick Use hardware acceleration when available, then restart Firefox"],
    ["Brave", "Settings › System › Use graphics acceleration when available, then Relaunch"],
  ],
};
// Where the browser gives no WebGL 2 at all (turned off, or the graphics driver on the browser's blocklist, as Brave and Chrome often have it on Linux, and they
// no longer fall back to drawing it in software) the game can draw nothing: main.js shows this, on its own, in place of a black screen.
export const NO_GL = {
  head: "This browser has WebGL 2 turned off",
  why: "The game draws everything with WebGL 2, so without it the screen stays black.",
  rows: [
    ...GPU_NOTICE.rows,
    ["Then check", "open chrome://gpu (brave://gpu, edge://gpu; about:support in Firefox): WebGL2 should say Hardware accelerated"],
    ["Still off?", "the browser has blocked your graphics driver, common on Linux: open chrome://flags (brave://flags), set Override software rendering list to Enabled, then Relaunch"],
  ],
};
export function showNoGl(into) {
  const page = el("div", "wl-text nogl"), box = el("div", "hm-notice");
  box.append(el("h3", "", tr(NO_GL.head)), el("p", "hm-notice-off", tr(NO_GL.why)), blockEl(trBlock(["rows", NO_GL.rows])));
  page.append(box);
  into.replaceChildren(page);
  into.style.display = "block";
}
// The software renderers (Chrome's SwiftShader, Mesa's llvmpipe and softpipe, Windows' Basic Render Driver), and the names a browser gives when it hides its
// renderer's (Safari's and Firefox's when they resist fingerprinting), which tell nothing.
export const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i, HIDDEN_GL = /^\s*(webkit webgl|mozilla|generic renderer)?\s*$/i;
// Whether this browser draws WebGL on the graphics card: "on", "off", or "unsure". Off: WebGL2 is refused when a context may not be slow
// (failIfMajorPerformanceCaveat, which the browsers refuse for software drawing) or there is none at all, or the renderer named is a software one. On: a
// renderer named that is none of those. Unsure: the renderer's name is hidden, or asking failed.
export function glAccel() {
  const lose = (gl) => gl?.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) { const any = document.createElement("canvas").getContext("webgl2"); lose(any); return "off"; }
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    lose(gl);
    return SOFTWARE_GL.test(name) ? "off" : HIDDEN_GL.test(name) ? "unsure" : "on";
  } catch { return "unsure"; }
}
export const ABOUT = 0, PLAY = TABS.length - 1, SAVE = TABS.findIndex((t) => t.plate === "SAVE DATA"), LANGUAGE = TABS.findIndex((t) => t.plate === "LANGUAGE"), NONE = -1;
// The language, chosen on LANGUAGE (lang.js): the panel's plates, the one in use lit as a chosen tab is. English is the
// translation the port was made from; Japanese is the original game's own text, set as its engine sets it; Chinese is the Chinese fan translation of the
// original game, set the same way; Portuguese is Fate Café's and HanabiWorks' Brazilian Portuguese fan translation, with its own menus, pictures and movies.
// Saves and progress are the same ones in all. In the apps 日本語, 中文 and PORTUGUÊS are downloaded when first chosen, and on the site a language's
// files are asked for only once it is the one played (lang.js LAYERS): nothing of Portuguese's for anyone who has not chosen it.
// The plates, the rows and PLAY's lines come from the language table (languages.js): a language is a row there.
export const LANG_PLATES = platesOf();
// What each is, as a short list under the plates (a row a language, and one on its way, as the other tabs' lists are), and one line under that.
export const LANG_ROWS = rowsOf();
// English's two translations (lang.js ENGLISH): two more of the panel's plates under the three while the game is in English, the one in use lit,
// with a line that recommends Tsukihimates.
export const EN_PLATES = [{ english: "tsukihimates", plate: "TSUKIHIMATES" }, { english: "aniplex", plate: "ANIPLEX" }];
export const EN_LINE = { head: "Which English translation?",
  note: "Tsukihimates (the fan translation) is recommended. Aniplex is the official translation." };
const CARRY = "Saves and progress carry over between languages. L changes it.";
// (the user, 2026-12-03: a translation's mistakes are its translators' to fix, not this site's)
export const LANG_ISSUES = "For translation problems, contact that language's translation team.";
// (in the apps: "日本語, 中文 and PORTUGUÊS are downloaded the first time they are chosen.", from the table's `download`)
export const langLineFor = (app, table = LANGUAGE_TABLE) => {
  const note = app ? downloadNoteOf(table) : null;
  return { head: "Language", rows: rowsOf(table), note: note ? `${note}\n${CARRY}` : CARRY };
};
export const LANG_LINE = langLineFor(APP);
const REOPEN = "tsuki.home.tab";   // (kept for one reload: the page a change of language comes back to, LANGUAGE)
// PLAY's line naming the language the game starts in (which may be the device's, never chosen), and where it is changed.
const STARTS = startLinesOf();
export const LANG_NOW = { en: STARTS.en, aniplex: "The game starts in English: Aniplex's official translation.", ...STARTS, change: "LANGUAGE changes it." };
// Export, Import and Remove, on SAVE DATA's page (savefile.js): three of the panel's plates under the list of what the browser holds now. The file is the
// Nintendo Switch game's own save, savedata000 (gamesave.js), so settings and progress go between the game and this page both ways; the saves made here
// ride in it too, for this page and the apps to read back (the game's own saves and the port's are not each other's). Import loads such a file's settings
// and progress over the browser's own, which are put aside, and its saves in the list's place where it carries any; Remove takes the file out again,
// after a question in the game's Yes / No window, and the browser's own are back. Both load the page again, back on SAVE DATA.
export const SAVE_PLATES = [{ act: "export", plate: "EXPORT SAVES" }, { act: "import", plate: "IMPORT SAVES" }, { act: "remove", plate: "REMOVE DATA" }];
// The 100% save's plate, next to REMOVE DATA: the same plate made `wider` than the others, for its longer words. Its warning is the question it asks
// when pressed (SAVE_TEXT.askFull).
export const FULL_PLATE = { act: "full", plate: "LOAD 100% SAVE", wider: 80 };
// The Ciel route save's plate, after it, as wide: a game with Arcueid's route finished (arcsave.js), which is what opens Ciel's route (G003).
export const CIEL_PLATE = { act: "ciel", plate: "START CIEL ROUTE", wider: 80 };
const HERE = APP ? "app" : "browser";   // where the saves are kept, as the page calls it
export const SAVE_TEXT_EN = {
  keys: "Keys: E exports, I imports.",
  now: `In this ${HERE} now`,
  empty: `No save data in this ${HERE} yet.`,
  nothing: "Nothing to remove: no imported file, 100% save or Ciel route save is loaded.",
  askRemove: "Remove the loaded save data?\nYour own save data comes back.",
  removed: "Removed. Your own save data is back.",
  // the 100% save (fullsave.js): its name on the page, the warning and question when its plate is pressed (three lines), the line after
  full: "The 100% save",
  askFull: "Not recommended.\nOnly do this if you have finished the game.\nLoad the 100% save?",
  fullLoaded: "Loaded the 100% save.",
  // the Ciel route save (arcsave.js): its name on the page, its question (three lines), and the line after, which says where the route begins
  ciel: "The Ciel route save",
  askCiel: "Loads a save with Arcueid's route finished,\nwhich opens Ciel's route.\nLoad it?",
  cielLoaded: "Loaded the Ciel route save. Ciel's route branches off on day 3 of a new game.",
  none: `Nothing to export yet: the game has not been played in this ${HERE}.`,
  // saves: how many of the saves made here went into the file, of: of how many (fewer where a loaded file's own saves leave no room: gamesave.js CARRY)
  exported: (name, saves = 0, of = 0) => (saves < of ? `Saved as ${name}, with ${saves} of your ${of} saves: the loaded file's own saves leave no room for the rest.`
    : saves === 1 ? `Saved as ${name}, with your save.` : saves ? `Saved as ${name}, with your ${saves} saves.` : `Saved as ${name}.`),
  unsaved: "The file could not be saved there.",
  // (what it holds is in the list above the plates) saves: how many of the file's saves are in the list now
  loaded: (name, saves = 0) => (saves === 1 ? `Loaded ${name}, with its save.` : saves ? `Loaded ${name}, with its ${saves} saves.` : `Loaded ${name}.`),
  // the file carries saves, and the browser's own list could not be put aside for them (no database): it stays
  loadedKept: (name) => `Loaded ${name}. Its saves were not loaded: this ${HERE} could not put your own aside, so they stay.`,
};
export const SAVE_TEXT = localize(SAVE_TEXT_EN);
// The line under the logo before a plate is chosen.
export const noneLine = (tabs) => `An unofficial fan rebuild of the Tsukihime remake. Choose a page above: ${tabs.slice(0, -1).map((t) => t.plate).join(", ")}, or ${tabs.at(-1).plate} to start the game.`;
export const NONE_LINE = tr(noneLine(TABS));
// The app's updates, on PLAY's page (update.js): one of the panel's plates, wider for its words as the 100% save's is, that looks for an update now.
export const UPDATE_PLATE = { act: "update", plate: "CHECK FOR UPDATES", wider: 80 };

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

// Resolves once the game has been started from PLAY ONLINE and the page has gone.
// started: called within the click or key that starts the game, while the browser still counts it as the player's (main.js asks for full screen there).
export async function openHome(ui, { started = null } = {}) {
  const page = ui.begin("home");
  // (the page's words in Japanese or Chinese take those faces: style.css html.ui-ja, html.ui-zh)
  if (UILANG !== "en") document.documentElement.classList.add(`ui-${UILANG}`);
  const black = ui.blackout(page, 1);
  const T = ui.touch ? TOUCH : null, P = T ? { w: T.bar.w, h: T.bar.h } : PLATE;
  const shown = T ? P.w * T.bar.scale : P.w;
  // by touch (TOUCH.home; held upright TOUCH.homeUpright, touch.js place sets html.upright): rows of L.cols plates, each row centred, so three
  // plates over three; the apps' five are few enough for one row (TOUCH.homeRow). With a mouse: all in one row.
  const upright = () => document.documentElement.classList.contains("upright");
  const LAND = TABS.length <= TOUCH.homeRow.cols ? TOUCH.homeRow : TOUCH.home;   // (on the game's stage: one row where they fit it)
  const rowOf = (L, i) => { const row = Math.floor(i / L.cols), count = Math.min(L.cols, TABS.length - row * L.cols); return [row, count]; };
  const spot = (i) => {
    if (!T) return [Math.round((1920 - (PLATE.pitch * (TABS.length - 1) + shown)) / 2) + i * PLATE.pitch, PLATE.y];
    const L = upright() ? TOUCH.homeUpright : LAND, [row, count] = rowOf(L, i);
    return [Math.round((L.w - (L.pitch * (count - 1) + shown)) / 2) + (i % L.cols) * L.pitch, L.y + row * L.rowPitch];
  };
  // (the official English is in a folder of its own, web/assets/aniplex, made from a dump of the game's global edition; it is not on the site, so its
  // choice is shown only where that folder is: a copy of the port played from its own files)
  const officialThere = fetch("/assets/aniplex/index.json").then((r) => r.ok).catch(() => false);
  // A language not yet released (the table's `gated`) has its plate and row only where its folder is: a translator's own copy of the port. Nothing is
  // asked for while no row is gated.
  const gated = gatedOf();
  const missing = new Set(gated.length ? (await Promise.all(gated.map((r) => fetch(`/assets/${r.layers.at(-1) || r.code}/index.json`)
    .then((x) => (x.ok ? null : r.code)).catch(() => r.code)))).filter(Boolean) : []);
  const langTable = missing.size ? LANGUAGE_TABLE.filter((r) => !missing.has(r.code)) : LANGUAGE_TABLE;
  const langPlates = missing.size ? platesOf(langTable) : LANG_PLATES, langLine = missing.size ? langLineFor(APP, langTable) : LANG_LINE;
  const [sheet, saveSheet, fullSheet, langSheet, updateSheet, enSheet, cielSheet] = await Promise.all([quickBarArt(TABS.map((t) => ({ label: tr(t.plate) })), P), quickBarArt(SAVE_PLATES.map((t) => ({ label: tr(t.plate) })), P),
    quickBarArt([{ label: tr(FULL_PLATE.plate) }], { w: P.w + FULL_PLATE.wider, h: P.h }), quickBarArt(langPlates.map((l) => ({ label: l.plate })), P),
    quickBarArt([{ label: tr(UPDATE_PLATE.plate) }], { w: P.w + UPDATE_PLATE.wider, h: P.h }), quickBarArt(EN_PLATES.map((l) => ({ label: l.plate })), P),
    quickBarArt([{ label: tr(CIEL_PLATE.plate) }], { w: P.w + CIEL_PLATE.wider, h: P.h }),
    ...ART.map((a) => { const i = new Image(); i.src = asset(`/assets/ui/${a}.webp`); return i.decode().catch(() => {}); })]);
  // (EXTRAS' plates, each a sheet of its own in its own colour; only where the page has that tab)
  const extraSheets = TABS.includes(EXTRAS_TAB)
    ? await Promise.all(EXTRA_PLATES.map((e) => quickBarArt([{ label: tr(e.plate) }], { w: P.w + e.wider, h: P.h }, tintPlate(e.tint)))) : [];
  const official = await officialThere;
  return new Promise((done) => {
    black.remove();
    page.classList.add("hm-page");
    const land = (e) => { e.classList.add("hm-land"); return e; };   // drawn on the game's stage only, not on the upright one
    page.append(land(sprite("TITLE_PARTS_JA", "title_bg1", 0, 0, 1920, 1080)));
    ui.menuBackground(page, { settled: true });
    const dim = sprite("DIALOG_PARTS_JA", "dialog_BG", 0, 0, 1920, 1080);   // the question window's backdrop, to quieten the moon behind the text
    dim.style.opacity = "0.5";
    page.append(land(dim), land(sprite("CONF_PARTS_JA", "config_innerbg", 180, 0, 1560, 1080)));
    // held upright: the same pictures, the title's covering the stage, Config's panel down its length (touch.css html.upright)
    page.append(el("div", "hm-tall hm-tall-bg"), el("div", "hm-tall hm-tall-dim"), el("div", "hm-tall hm-tall-panel"));
    const list = el("div", "logscroll wl-scroll hm-scroll"), inner = el("div", "wl-text hm-text");
    list.append(inner);
    page.append(list);
    const barBox = T ? page.appendChild(el("div", "hm-bar")) : page;
    ui.scrollBar(barBox, list, () => list.scrollHeight > list.clientHeight + 1);
    ui.helpBar(page, ["Choose", "Change page", "Scroll"]);

    const bar = el("div", T ? "modepanel hm" : "modepanel");
    if (T) bar.append(...panelBack(LAND.height), el("div", "hm-tall hm-tall-strip")); else bar.append(sprite("MODEPNL_PARTS_JA", "modepanel_window", 0, 0, 1920, 96));
    if (T && LAND === TOUCH.homeRow) page.classList.add("hm-row1");   // (touch.css: the lower strip, the longer column)
    page.append(bar);
    page.append(black);   // over all but the bar, which has a level of its own and slides

    const accel = T ? "on" : glAccel();   // ("on" by touch: the notice is not shown there)
    let tab = -1, shownAt = 0, leaving = false, prompt = null, pulse = { alpha: 0, up: true };
    // ---- Export and Import (savefile.js) ----
    let status = null, said = null;   // the line under the plates, and what it says (kept while the page is drawn again)
    const say = (text, bad = false) => { text = tr(text); said = { text, bad }; if (status) { status.textContent = text; status.classList.toggle("bad", bad); } };
    const exportNow = async () => {
      if (leaving) return;
      ui.audio.start();
      ui.sound(1);
      let out = null;
      try { out = await exportFile(localStorage, hasImported() ? await loadBase() : null, (ui.vm || globalThis.vm)?.gallery?.seen || null); } catch { /* storage refused: nothing to export */ }
      if (!out) { say(SAVE_TEXT.none, true); return; }
      const { file, saves, of } = out;
      if (HOST) {
        // in the app there is no browser to take a download: the app asks where the file is to go and writes it there (apphost.js saveFile)
        try {
          const kept = await HOST.call("saveFile", { name: FILE_NAME, data: toBase64(file) });
          if (kept.saved) say(SAVE_TEXT.exported(kept.name || FILE_NAME, saves, of));
        } catch { say(SAVE_TEXT.unsaved, true); }
        return;
      }
      const a = el("a"), href = URL.createObjectURL(new Blob([file], { type: "application/octet-stream" }));
      a.href = href; a.download = FILE_NAME;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
      say(SAVE_TEXT.exported(FILE_NAME, saves, of));
    };
    // The file's parts in the browser's place and the file itself kept, then the page again: everything the game read when it loaded is read anew,
    // and the page comes back here.
    // (its saves too, where it carries any: savefile.js importFile; the note then says how many, or that they could not be loaded)
    const load = async (sys, bytes, { note = null, ...how } = {}) => {
      if (leaving) return;
      leaving = true;
      let got;
      try { got = await importFile(sys, bytes, localStorage, how); } catch (e) { leaving = false; say(e.message, true); return; }
      note ??= got.kept ? SAVE_TEXT.loaded(FILE_NAME, got.saves) : SAVE_TEXT.loadedKept(FILE_NAME);
      ui.sound(6);
      try { sessionStorage.setItem(NOTE, note); } catch { /* it opens on its first page */ }
      await keepBase(bytes);
      ui.fadeBlack(black, 1, FADE.out * 2, () => location.reload());
    };
    const picker = el("input");
    picker.type = "file"; picker.hidden = true;   // (the game's file has no extension, so any file may be picked; readSaves tells)
    picker.addEventListener("click", (e) => e.stopPropagation());
    picker.addEventListener("change", async () => {
      const f = picker.files?.[0];
      picker.value = "";   // (the same file can be chosen again)
      if (!f || leaving) return;
      let sys, bytes;
      try {
        bytes = f.size === GAME.size ? new Uint8Array(await f.arrayBuffer()) : null;   // (a file of another size is not read at all)
        sys = readSaves(bytes);
      } catch (e) { say(e.message, true); return; }
      if (leaving) return;
      say("");
      load(sys, bytes);   // (no question: the browser's own data is put aside, and Remove brings it back)
    });
    page.append(picker);
    const importPick = () => { if (leaving) return; ui.audio.start(); ui.sound(1); picker.click(); };
    // Remove: after the question, the imported file's settings and progress out and the browser's own back (savefile.js removeImported), the kept
    // file dropped, then the page again, as after an import.
    const removeNow = () => {
      if (leaving) return;
      ui.audio.start();
      ui.sound(1);
      if (!hasImported()) { say(SAVE_TEXT.nothing, true); return; }
      ui.dialog(SAVE_TEXT.askRemove, async (back) => {
        back();
        if (leaving) return;
        leaving = true;
        try { if (!(await removeFile())) { leaving = false; return; } } catch (e) { leaving = false; say(e.message, true); return; }
        ui.sound(6);
        try { sessionStorage.setItem(NOTE, SAVE_TEXT.removed); } catch { /* it opens on its first page */ }
        await dropBase();
        ui.fadeBlack(black, 1, FADE.out * 2, () => location.reload());
      }, (back) => { back(); ui.sel = NONE; }, { startNo: true });
    };
    // Load 100% save: a finished game's progress (fullsave.js), loaded as an imported file is but for the settings, which stay the player's. Pressed,
    // it warns and asks in the game's Yes / No window, starting on No: it is not recommended, and only for those who have finished the game.
    const fullNow = () => {
      if (leaving) return;
      ui.audio.start();
      ui.sound(1);
      ui.dialog(SAVE_TEXT.askFull, (back) => {
        back();
        let bytes, sys;
        try { bytes = fullSaveFile(); sys = readSaves(bytes); } catch (e) { say(e.message, true); return; }
        load(sys, bytes, { label: SAVE_TEXT.full, keepSettings: true, note: SAVE_TEXT.fullLoaded });
      }, (back) => { back(); ui.sel = NONE; }, { startNo: true, three: true });
    };
    // Start Ciel route: a game with Arcueid's route played to its end (arcsave.js), loaded as the 100% save is (the settings stay the player's), so
    // that Ciel's route is open in a new game. Pressed, it says what it loads and asks in the game's Yes / No window, starting on No.
    const cielNow = () => {
      if (leaving) return;
      ui.audio.start();
      ui.sound(1);
      ui.dialog(SAVE_TEXT.askCiel, (back) => {
        back();
        let bytes, sys;
        try { bytes = arcSaveFile(); sys = readSaves(bytes); } catch (e) { say(e.message, true); return; }
        load(sys, bytes, { label: SAVE_TEXT.ciel, keepSettings: true, note: SAVE_TEXT.cielLoaded });
      }, (back) => { back(); ui.sel = NONE; }, { startNo: true, three: true });
    };
    // ---- the app's updates (update.js) ----
    // Looked for once the page is up, where there is a connection. One found is asked about in the game's Yes / No window, with its size; Yes
    // downloads it under the game's notice window, which counts the download and stops it when pressed, and then the page loads again in the new
    // version, back on PLAY. PLAY's page says where things stand, and its plate looks again. Nothing is asked once the game has been started.
    const U = localize(UPDATE_TEXT);
    let upd = { state: HOST ? "checking" : "none" }, updBusy = false, updLine = null, updVersion = null;
    const updSay = () => {
      if (updVersion) updVersion.textContent = upd.version ? U.version(upd) : "";
      if (!updLine) return;
      updLine.textContent = upd.state === "update" ? U.found(upd.bytes) : U[upd.state] || "";
      updLine.classList.toggle("bad", ["offline", "shell", "rejected", "failed", "stopped"].includes(upd.state));
    };
    const updLook = async (force = false) => {
      if (!HOST || updBusy) return;
      updBusy = true;
      upd = { ...upd, state: "checking" };
      updSay();
      try { upd = await checkUpdate(HOST, { force }); } catch { upd = { ...upd, state: "offline" }; }
      updBusy = false;
      updSay();
    };
    // plan: the update, or a language's (lang: its files are what is downloaded, and the page comes back in it)
    const updGet = async (plan = upd, lang = null) => {
      if (leaving || updBusy || plan.state !== "update") return;
      updBusy = true;
      const name = tr(LANG_NAMES[lang]), loading = (done, total) => (lang ? U.langLoading(name, done, total) : U.loading(done, total));
      let got = { done: 0, total: plan.bytes }, stopped = false;
      const note = ui.notify(loading(0, plan.bytes), { held: true, centred: true, live: () => loading(got.done, got.total),
        pressed: () => { if (!stopped) { stopped = true; HOST.call("cancel").catch(() => {}); } } });
      try {
        await runUpdate(HOST, plan, (p) => { got = p; });
      } catch {
        note.close();
        updBusy = false;
        if (lang) { ui.notify(stopped ? U.langStopped(name) : U.langFailed(name), { centred: true }); return; }
        upd = { ...upd, state: stopped ? "stopped" : "failed" };
        updSay();
        ui.notify(stopped ? U.stopped : U.failed, { centred: true });
        return;
      }
      // it is in: the page again, in the new version, or in the language on PLAY
      leaving = true;
      note.close();
      ui.sound(6);
      try {
        if (!lang || plan.newer) sessionStorage.setItem(UPDATED, "1");
        if (lang) { chooseLang(lang); sessionStorage.setItem(REOPEN, "language"); }
      } catch { /* it opens on its first page */ }
      ui.fadeBlack(black, 1, FADE.out * 2, () => location.reload());
    };
    // A language the app has not got (in the app, 日本語 or 中文 the first time): what it needs is looked up on the site, and asked about in the
    // game's Yes / No window with its size; Yes downloads it as an update is downloaded, and the page comes back in that language.
    const getLang = async (lang) => {
      if (leaving || updBusy) return;
      ui.sound(1);
      const name = tr(LANG_NAMES[lang]);
      updBusy = true;
      let plan;
      try { plan = await langPlan(HOST, lang); } catch { plan = { state: "offline" }; }
      updBusy = false;
      if (leaving || ui.items !== own) return;
      const no = (back) => { back(); ui.sel = NONE; };
      if (plan.state === "shell") ui.dialog(U.askShell, (back) => { back(); HOST.call("open", { url: DOWNLOAD_PAGE }).catch(() => {}); }, no);
      else if (plan.state !== "update") ui.notify(U.langOffline(name), { centred: true });
      else ui.dialog(U.askLang(name, plan.bytes, plan.newer), (back) => { back(); updGet(plan, lang); }, no, plan.newer ? { three: true } : {});
    };
    // whether the app has a language's files (asked of the app each time: an update may have brought them)
    const langIn = async (lang) => { try { return hasLang((await HOST.call("info")).update?.current, lang); } catch { return false; } };
    // The question, where there is something to ask and nothing else is being asked.
    const updAsk = () => {
      if (leaving || updBusy || ui.items !== own) return;
      const no = (back) => { back(); ui.sel = NONE; };
      if (upd.state === "update") ui.dialog(U.ask(upd.bytes), (back) => { back(); updGet(); }, no);
      else if (upd.state === "shell") ui.dialog(U.askShell, (back) => { back(); HOST.call("open", { url: DOWNLOAD_PAGE }).catch(() => {}); }, no);
    };
    const updateNow = async () => {
      if (leaving || updBusy) return;
      ui.audio.start();
      ui.sound(1);
      if (upd.state !== "update") await updLook(true);
      updAsk();
    };
    const updateBlock = () => {
      const box = el("div", "hm-update"), row = el("div", "hm-save-row");
      row.append(savePlate(UPDATE_PLATE, 0, updateSheet, P.w + UPDATE_PLATE.wider));
      updVersion = el("p", "hm-update-version");
      updLine = el("p", "hm-save-status");
      updLine.setAttribute("role", "status");
      box.append(row, updLine, updVersion);
      updSay();
      return box;
    };
    const saveActs = { export: exportNow, import: importPick, remove: removeNow, full: fullNow, ciel: cielNow, update: updateNow };
    // What the browser holds now (savefile.js loadedData): four figures side by side across the page, as the page's other figures are (welcome.js
    // "facts"), counted as the game's own screens count them, and under them whether an imported file is loaded.
    const dataBlock = () => {
      const box = el("div", "hm-data");
      const tables = { chart: (ui.vm || globalThis.vm)?.flowChart || null, gallery: (ui.vm || globalThis.vm)?.gallery || null };
      let data = null;
      try { data = loadedData(localStorage, tables); } catch { /* storage refused: nothing to list */ }
      box.append(el("h3", "", SAVE_TEXT.now));
      if (!data) { box.append(el("p", "hm-data-none", SAVE_TEXT.empty)); return box; }
      box.append(blockEl(["facts", data.facts.map(([n, what]) => [n, tr(what)])]));
      if (data.file) box.append(el("p", "hm-data-file", tr(data.file)));
      return box;
    };
    // One of the panel's plates for the page: s its act and words, i its column of the sheet `art`, w its width. In the art's rows: 1 normal, 2
    // under the pointer, 3 pressed.
    const savePlate = (s, i, art = saveSheet, w = P.w) => {
      const b = el("button", "qbtn hm-save-plate", tr(s.plate));
      b.style.cssText = `width:${w}px;height:${P.h}px;`;
      const paint = (r) => {
        b.className = `qbtn hm-save-plate r${r}${art ? " art" : ""}${w > P.w ? " wide" : ""}`;
        if (art) { b.style.backgroundImage = `url("${art}")`; b.style.backgroundPosition = `${-i * w}px ${-r * P.h}px`; }
      };
      paint(1);
      b.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") paint(2); });
      b.addEventListener("pointerleave", () => paint(1));
      b.addEventListener("pointerdown", () => paint(3));
      b.addEventListener("pointerup", (e) => paint(e.pointerType === "touch" ? 1 : 2));
      b.addEventListener("pointercancel", () => paint(1));
      b.addEventListener("click", (e) => { e.stopPropagation(); saveActs[s.act](); });
      return b;
    };
    // EXTRAS' plates: the site in a tab of its own, opened within the click so that no popup blocker takes it (in the app, in the system's browser)
    const openSite = (href) => {
      if (leaving) return;
      ui.audio.start();
      ui.sound(1);
      if (HOST) { HOST.call("open", { url: href }).catch(() => {}); return; }
      globalThis.open(href, "_blank", "noopener");
    };
    // EXTRAS' plates light as the panel's plates above do (the user, 2026-12-01: "glow ... doesnt match how it works on the buttons on the top
    // bar"): a ButtonState each, stepped with the panel's (ui.animate); under the pointer the bright row, with the same row laid over it additively
    // that flashes and fades over 10 frames; pressed, the pressed row for 10 frames. extraPlates: those on the page now (show() empties it).
    let extraPlates = [];
    const extraBlock = (n) => {
      const e = EXTRA_PLATES[n], art = extraSheets[n] || null, w = P.w + e.wider;
      const wide = e.wider > 0 ? " wide" : "";
      const b = el("button", `qbtn hm-save-plate${wide} r1${art ? " art" : ""}`, tr(e.plate));
      b.style.cssText = `width:${w}px;height:${P.h}px;`;
      b.setAttribute("aria-label", `${tr(e.plate)}: ${tr(e.name)}`);   // (both plates say PLAY ONLINE)
      const lit = el("div", "sp fx-add");
      lit.style.cssText = `left:0;top:0;width:${w}px;height:${P.h}px;opacity:0;`;
      if (art) { b.style.backgroundImage = lit.style.backgroundImage = `url("${art}")`; b.style.backgroundPosition = `0 ${-P.h}px`; lit.style.backgroundPosition = `0 ${-2 * P.h}px`; }
      b.append(lit);
      const x = { b, lit, art, wide, st: new ButtonState(), hover: false, row: 1 };
      b.addEventListener("pointerenter", (ev) => { if (ev.pointerType !== "touch") x.hover = true; });
      b.addEventListener("pointerleave", () => { x.hover = false; });
      b.addEventListener("click", (ev) => { ev.stopPropagation(); if (leaving) return; x.st.pressFor(10); openSite(e.href); });
      extraPlates.push(x);
      const row = el("div", "hm-save-row hm-extra");
      row.append(b);
      return row;
    };
    const stepExtras = (dt) => {
      for (const x of extraPlates) {
        x.st.step(dt, x.hover);
        const row = x.st.state === 4 ? 3 : x.hover ? 2 : 1;
        if (x.row !== row) {
          x.row = row;
          x.b.className = `qbtn hm-save-plate${x.wide} r${row}${x.art ? " art" : ""}`;
          if (x.art) x.b.style.backgroundPosition = `0 ${-row * P.h}px`;
        }
        x.lit.style.opacity = String(x.art ? x.st.flash : 0);
      }
    };
    const savesBlock = () => {
      const box = el("div", "hm-saves");
      const row = el("div", "hm-save-row");
      SAVE_PLATES.forEach((s, i) => row.append(savePlate(s, i)));
      row.append(savePlate(FULL_PLATE, 0, fullSheet, P.w + FULL_PLATE.wider));   // next to REMOVE DATA
      row.append(savePlate(CIEL_PLATE, 0, cielSheet, P.w + CIEL_PLATE.wider));   // and after it
      status = el("p", `hm-save-status${said?.bad ? " bad" : ""}`, said?.text ?? "");
      status.setAttribute("role", "status");
      box.append(row);
      if (!T) box.append(el("p", "hm-save-note", SAVE_TEXT.keys));
      box.append(status);
      return box;
    };
    // Another language: kept, and the page loaded again in it (every table is read in one language from the start), coming back to PLAY ONLINE.
    const setLang = async (lang) => {
      if (leaving || updBusy) return;
      ui.audio.start();
      if (HOST && lang !== LANG && LANG_DIRS[lang] && !(await langIn(lang))) { getLang(lang); return; }
      if (leaving || !chooseLang(lang)) { ui.sound(1); return; }
      reloadIn();
    };
    // the page again, in the language (and English translation) now kept, back on PLAY ONLINE
    const reloadIn = () => {
      leaving = true;
      ui.sound(6);
      try { sessionStorage.setItem(REOPEN, "language"); } catch { /* opens on its first page */ }
      ui.fadeBlack(black, 1, FADE.out * 2, () => {
        const u = new URL(location.href);
        u.searchParams.delete("lang");      // (an address that names a language would keep it,
        u.searchParams.delete("english");   // or a translation)
        location.replace(u);
      });
    };
    // English's two translations: shown under the three whenever the game is in English (the user, 2026-11-16: "keep this open all the time", then
    // "show it only when on english"); from 日本語 or 中文, ENGLISH comes back in the one chosen before, and they show there.
    let langBox = null;
    const setEnglish = (english) => {
      if (leaving || updBusy) return;
      ui.audio.start();
      if (!chooseEnglish(english)) { ui.sound(1); drawLang(); return; }   // (the one in use: kept as chosen, nothing to load)
      reloadIn();
    };
    // A row of the panel's plates: `list` the plates (word in `plate`), `sheet` their art, `on` whether one is the one in use, `press` what a click does.
    const plateRow = (list, art, on, press) => {
      const row = el("div", "hm-lang-row");
      for (const [i, l] of list.entries()) {
        const b = el("button", "qbtn hm-lang-plate", l.plate);
        const lit = on(l);
        b.style.cssText = `width:${P.w}px;height:${P.h}px;`;
        b.setAttribute("aria-pressed", String(lit));
        const paint = (hover) => {
          const r = lit ? 3 : hover ? 2 : 1;
          b.className = `qbtn hm-lang-plate r${r}${art ? " art" : ""}`;
          if (art) { b.style.backgroundImage = `url("${art}")`; b.style.backgroundPosition = `${-i * P.w}px ${-r * P.h}px`; }
        };
        paint(false);
        b.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") paint(true); });
        b.addEventListener("pointerleave", () => paint(false));
        b.addEventListener("click", (e) => { e.stopPropagation(); press(l); });
        row.append(b);
      }
      return row;
    };
    const drawLang = () => {
      if (!langBox) return;
      const parts = [plateRow(langPlates, langSheet, (l) => l.lang === LANG, (l) => setLang(l.lang))];
      if (LANG === "en" && official) {
        // (the translation in use lit)
        const pick = el("div", "hm-en");
        pick.append(el("h3", "", tr(EN_LINE.head)), plateRow(EN_PLATES, enSheet, (l) => l.english === ENGLISH, (l) => setEnglish(l.english)),
          el("p", "hm-lang-note", tr(EN_LINE.note)));
        parts.push(pick);
      }
      const rows = blockEl(trBlock(["rows", langLine.rows]));
      rows.classList.add("hm-rows", "hm-lang-rows");
      parts.push(rows, el("p", "hm-lang-note", tr(langLine.note)), el("p", "hm-lang-note", tr(LANG_ISSUES)));
      langBox.replaceChildren(...parts);
    };
    // PLAY's and ABOUT's lines in red, only where they are so: the sound's (the decode is asked once, formats.js, and the line comes when it answers; never
    // once a sound of the game's has decoded), then the movies'. On ABOUT they stand where its note stood, set as a note.
    const mediaBlock = () => {
      const cls = tab === ABOUT ? "wl-note hm-cant" : "hm-cant";
      const box = el("div", "hm-media"), line = (kind) => el("p", cls, tr(mediaLine(kind)));
      if (!moviesPlay()) box.append(line("movies"));
      soundPlays().then((ok) => { if (!ok && !ui.audio.decoded) box.prepend(line("sound")); });
      return box;
    };
    const langBlock = () => {
      langBox = el("div", "hm-lang");
      drawLang();
      return langBox;
    };
    // A link: a page in a tab of its own, or with a file name a download.
    const linkEl = (cls, text, href, file) => {
      const a = el("a", cls, text);
      a.href = href;
      a.rel = "noopener";
      if (file) a.download = file; else a.target = "_blank";
      a.addEventListener("click", (e) => {
        e.stopPropagation(); ui.audio.start(); ui.sound(1);
        // (in the app a web page opens in the system's browser, not in the game's window)
        if (HOST && /^https:\/\//.test(a.href)) { e.preventDefault(); HOST.call("open", { url: a.href }).catch(() => {}); }
      });
      return a;
    };
    const block = (b) => {
      if (b[0] === "lang") return langBlock();
      if (b[0] === "langnow") {
        const now = LANG === "en" ? (ENGLISH === "aniplex" ? LANG_NOW.aniplex : LANG_NOW.en) : LANG_NOW[LANG];
        return el("p", "hm-centre hm-langnow", `${tr(now)} ${tr(LANG_NOW.change)}`);
      }
      if (b[0] === "update") return updateBlock();
      if (b[0] === "media") return mediaBlock();
      if (b === PLAY_LINE && appleTouch()) return blockEl(trBlock(MEDIA_TEXT.playApple));
      if (b[0] === "saves") return savesBlock();
      if (b[0] === "extra") return extraBlock(b[1]);
      if (b[0] === "data") return dataBlock();
      if (b[0] === "press") {
        prompt = el("button", "hm-press");
        prompt.setAttribute("aria-label", "Press any button to start");
        prompt.style.opacity = "0";
        prompt.addEventListener("click", (e) => { e.stopPropagation(); start(); });
        return prompt;
      }
      if (b[0] === "gpu") {
        const box = el("div", "hm-notice");
        box.append(el("h3", "", tr(GPU_NOTICE.head)));
        if (accel === "off") box.append(el("p", "hm-notice-off", tr(GPU_NOTICE.off)));
        box.append(blockEl(trBlock(["rows", GPU_NOTICE.rows])));
        return box;
      }
      if (b[0] === "link") return linkEl("hm-link", tr(b[1]), b[2], b[3]);
      if (b[0] === "linked") {
        // (a paragraph with a link among its words: what is between [[ and ]], wherever the page's language has it)
        const text = trBlock(b)[1], m = /^(.*?)\[\[(.+?)\]\](.*)$/s.exec(text), p = el("p");
        if (m) p.append(m[1], linkEl("hm-inline", m[2], b[2]), m[3]); else p.textContent = text;
        return p;
      }
      const e = blockEl(trBlock(b));
      if (b[0] === "facts" && b[1].length === 3) e.classList.add("hm-three");   // (three figures stay in one row, even upright)
      if (b[0] === "rows" && tab !== ABOUT) e.classList.add("hm-rows");   // (names this short need no 500 px column; About keeps the first page's)
      if (b === FULL_KEY_LINE) e.classList.add("hm-centre");
      return e;
    };
    // k: a tab, or NONE: what the page opens on, the logo and a line naming the plates
    const show = (k) => {
      tab = k;
      prompt = null;
      status = null;
      extraPlates = [];
      updLine = updVersion = null;
      pulse = { alpha: 0, up: true };
      if (k === NONE) {
        inner.replaceChildren(el("div", "wl-logo hm-logo"), el("p", "wl-note hm-lead", NONE_LINE));
        inner.style.opacity = "0";
        shownAt = 0;
        list.scrollTop = 0;
        return;
      }
      inner.replaceChildren(...TABS[k].sections.map((s, n) => {
        const part = el("div", s.cls ? `hm-part ${s.cls}` : "hm-part");
        // (on a touch device the PLAY ONLINE page also says, under its prompt, how the game is played by touch: there are no hints to find by resting a
        // pointer)
        const kept = s.blocks.filter((b) => (b[0] !== "gpu" || accel !== "on") && !(T && b === FULL_KEY_LINE));
        const blocks = T && k === PLAY && n === 0 ? [...kept, ...TOUCH_INTRO] : kept;
        part.append(el("h2", "", tr(s.head)), ...blocks.map(block));
        return part;
      }));
      inner.style.opacity = "0";
      shownAt = 0;
      list.scrollTop = 0;
    };
    // the plates' places, again whenever the window is turned (by touch a row above or below is two arrows away: Left and Right walk them all)
    const place = () => plates.forEach((b, i) => { const [x, top] = spot(i); b.style.left = `${x}px`; b.style.top = `${top}px`; });
    addEventListener("resize", place);
    const leave = () => {
      bar.classList.remove("on");
      ui.fadeBlack(black, FADE.to, FADE.out, () => { removeEventListener("resize", place); ui.close(); done(); });
    };
    // PRESS ANY BUTTON: as the title's, sound 6 and the black, here into the game's title or its opening.
    function start() {
      if (leaving || tab !== PLAY) return;
      leaving = true;
      started?.();         // full screen, now and not before (main.js)
      ui.audio.start();    // the click or key the browser wanted
      ui.sound(6);
      plates[PLAY].st.pressFor(10);
      ui.after(10, leave);
    }
    // On PLAY ONLINE a click anywhere on its page is the button too; a drag that scrolls it is not a click.
    list.addEventListener("click", (e) => { if (tab === PLAY && !e.target.closest("a, .hm-lang, .hm-update")) start(); });
    const plates = TABS.map((t, i) => {
      const b = el("button", "qbtn r1", tr(t.plate));   // the word, where the art cannot be made
      b.style.cssText = `left:${spot(i)[0]}px;top:${spot(i)[1]}px;width:${P.w}px;height:${P.h}px;`;
      const lit = el("div", "sp fx-add");
      lit.style.cssText = `left:0;top:0;width:${P.w}px;height:${P.h}px;opacity:0;`;
      b.append(lit);
      b.lit = lit;
      b.st = new ButtonState();
      if (sheet) {
        b.style.backgroundImage = lit.style.backgroundImage = `url("${sheet}")`;
        lit.style.backgroundPosition = `${-i * P.w}px ${-2 * P.h}px`;
      }
      bar.append(b);
      ui.add(b, () => {
        if (leaving) return;
        if (i === PLAY && tab === PLAY) { start(); return; }   // PLAY ONLINE pressed on its own page: the button the prompt asks for
        ui.audio.start();
        ui.sound(1);
        b.st.pressFor(10);
        if (i !== tab) show(i);
      }, { sound: null });
      return b;
    });
    show(NONE);
    ui.sel = NONE;      // no plate lit: the keys' cursor comes in with the first arrow, Tab or pointer
    // The plates are this page's items. A question over the page (the Yes / No window) has items of its own, and while it is up the cursor is
    // on those: its number says nothing about the plates then (it lit ABOUT for No and GITHUB for Yes).
    const own = ui.items, cursor = () => (ui.items === own ? ui.sel : NONE);
    // (after an import the page comes back on SAVE DATA, saying what was loaded)
    try {
      const note = sessionStorage.getItem(NOTE);
      if (note) { sessionStorage.removeItem(NOTE); said = { text: note, bad: false }; show(SAVE); ui.select(SAVE); }
    } catch { /* its first page */ }
    // (after a change of language the page comes back where it was, on PLAY ONLINE)
    try {
      const back = sessionStorage.getItem(REOPEN);
      if (back) { sessionStorage.removeItem(REOPEN); const k = back === "play" ? PLAY : LANGUAGE; show(k); ui.select(k); }
    } catch { /* its first page */ }
    // (an address ending in #download opens on DOWNLOAD: where an app that needs a newer download sends its player, update.js DOWNLOAD_PAGE)
    const downloads = TABS.findIndex((t) => t.plate === "DOWNLOAD");
    if (downloads >= 0 && globalThis.location?.hash === "#download") { show(downloads); ui.select(downloads); }
    // In the app: the page is up, so the version it runs is kept (an update that never got this far is taken out again by the app); after an
    // update it comes back on PLAY, saying so; and the site is asked whether there is a newer one (not on iOS, where app updates ship as IPAs and
    // arcueid.date is only contacted when a player downloads a language pack on LANGUAGE).
    if (HOST) {
      HOST.call("confirm").catch(() => {});
      if (APP !== "ios") {
        let updated = false;
        try { updated = !!sessionStorage.getItem(UPDATED); sessionStorage.removeItem(UPDATED); } catch { /* its first page */ }
        if (updated) { show(PLAY); ui.select(PLAY); }
        updLook().then(() => {
          if (updated && upd.state === "current") { upd = { ...upd, state: "done" }; updSay(); }
          else if (!updated) updAsk();
        });
      }
    }

    ui.keyFn = (e) => {
      const k = e.key;
      if (k === "F5" || k === "F11" || k === "F12") return false;
      if (leaving) return true;
      if (k === "ArrowLeft" || k === "ArrowRight") {
        const step = k === "ArrowLeft" ? -1 : 1;
        ui.move(ui.sel === NONE ? (step > 0 ? 0 : TABS.length - 1) : ui.sel + step);   // (from no plate: the first, or the last)
      }
      else if (k === "Enter" || k === " ") { if (!e.repeat) ui.choose(ui.sel); }
      else if (k === "Tab") {
        if (!e.repeat) { const next = tab === NONE ? (e.shiftKey ? TABS.length - 1 : 0) : (tab + (e.shiftKey ? -1 : 1) + TABS.length) % TABS.length; ui.audio.start(); ui.sound(1); show(next); ui.select(next); }
      }
      else if ((k === "e" || k === "E") && tab === SAVE && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) exportNow(); }
      else if ((k === "i" || k === "I") && tab === SAVE && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) importPick(); }
      else if ((k === "l" || k === "L") && (tab === LANGUAGE || tab === PLAY) && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) setLang(langPlates[(langPlates.findIndex((l) => l.lang === LANG) + 1) % langPlates.length].lang); }
      else if (k === "ArrowUp") list.scrollTop -= 120;
      else if (k === "ArrowDown") list.scrollTop += 120;
      else if (k === "PageUp") list.scrollTop -= 760;
      else if (k === "PageDown") list.scrollTop += 760;
      else if (k === "Home") list.scrollTop = 0;
      else if (k === "End") list.scrollTop = list.scrollHeight;
      return true;
    };

    ui.animate((dt) => {
      plates.forEach((b, i) => {
        const on = i === cursor();
        b.st.step(dt, on);
        const row = b.st.state === 4 || i === tab ? 3 : on ? 2 : 1;
        if (b.row !== row) {
          b.row = row;
          b.className = `qbtn r${row}${sheet ? " art" : ""}`;
          if (sheet) b.style.backgroundPosition = `${-i * P.w}px ${-row * P.h}px`;
        }
        b.lit.style.opacity = String(sheet ? b.st.flash : 0);
      });
      stepExtras(dt);
      if (shownAt < 18) { shownAt = Math.min(18, shownAt + dt); inner.style.opacity = String(shownAt / 18); }
      if (prompt && !leaving) { pulse = pressPulse(pulse, dt); prompt.style.opacity = String(pulse.alpha); }
    });
    ui.fadeBlack(black, 0, FADE.in);
    requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("on")));
  });
}
