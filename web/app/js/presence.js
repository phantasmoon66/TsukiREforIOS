// presence.js - what the desktop app shows on Discord: the route being played, the in-game day, and the play time.
//
// Discord counts the elapsed time itself, so the page sends the moment the play time stood at 0 (the start of the
// activity's timer), not the time as words. The play time is kept in localStorage, in milliseconds, and grows only
// while a story runs and the page is visible: menus count, the title and a gallery replay do not. A player from before
// this feature starts at 0.
//
// The page's wish goes to the desktop app through apphost.js (host `presence`). The app finds Discord's local pipe and
// keeps the wish (desktop/discord.js); nothing here reaches the network. The feature is desktop-only: the module is
// made only when the app's info says it has `presence`, and the Config -> Controls -> Desktop switch is shown only then.
import { HOST } from "./apphost.js";

const STORE = "tsuki.playtime";
const FLUSH_MS = 15000;
const SPLIT = "03_00_ARC03_5B";                  // the day-3 scene after which the route is Arcueid's or Ciel's
const SENSEI = "Ciel-sensei's Corner";
// Ciel's day-3 scenes that sort (and so are indexed) after the split but are played before the route is chosen.
const PRE_SPLIT_CIEL = new Set(["03_01_CIEL03_1", "03_01_CIEL03_2_1", "03_01_CIEL03_2_3"]);
// Ciel's route starts before F058 is set (04_01_CIEL04_1, its first day-4 scene, sets it at op 60): these name
// Ciel's route themselves, and the flag would still say Arcueid's.
const CIEL_START = new Set(["03_01_CIEL03_3_2", "03_01_CIEL03_3_2B", "03_01_CIEL03_3_3", "03_01_CIEL03_3_3B",
  "03_01_CIEL03_3_3C", "04_01_CIEL04_1"]);
// The day-5 scenes Ciel's line plays before the choice at 05_00_ARC05_3, whose "Stay here until nightfall, at least."
// leaves it for Arcueid's route at 05_00_ARC05_3_2 (which sets F053=2). None of them can follow that branch.
const BEFORE_NIGHTFALL = new Set(["05_00_ARC05_1", "05_00_ARC05_1B", "05_00_ARC05_1C", "05_00_ARC05_2", "05_00_ARC05_2_2",
  "05_00_ARC05_3"]);
// Scripts that name no route of their own: the offer before a Ciel-sensei corner (QACALL) and the staff roll after an
// ending. They keep the route last played.
const CONTINUES = new Set(["QACALL", "STAFFROLL"]);

export const PROLOGUE = "Prologue";
export const COMMON = "Common Route";
export const ARCUEID = "Arcueid Route";
export const CIEL = "Ciel Route";
export { SENSEI };

export function readPlaytime(storage = globalThis.localStorage) {
  try {
    const value = Number(storage?.getItem(STORE));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch { return 0; }
}

// The route a script belongs to. `split` is the index of 03_00_ARC03_5B in the script list (the story's common route
// runs through it); -1 when the list is not known yet, where the day stands in for it. `previous` is the route last
// shown, for QACALL and STAFFROLL, which name none of their own. `flags` is the story's variables (vm.vars): F058 is
// the route chosen at the split, and F053=2 is the wrong branch that starts at 05_00_ARC05_3_2 under F058=1. A variable
// that was never set reads as 0, as the engine reads it (vm.getVar): a rewind from the flowchart keeps only the
// variables that are not 0, so on Arcueid's route it leaves F058 out.
export function routeOf(name, index = 0, split = -1, previous = null, flags = {}) {
  if (!name) return null;
  if (CONTINUES.has(name)) return previous;
  if (/^QA/i.test(name)) return SENSEI;
  if (/^00_/.test(name)) return PROLOGUE;
  if (split >= 0) {
    if (index <= split) return COMMON;
  } else {
    const day = dayOf(name);
    if (day === null || day <= 3) return COMMON;
  }
  if (PRE_SPLIT_CIEL.has(name)) return COMMON;
  if (CIEL_START.has(name)) return CIEL;
  if ((Number(flags?.F058) || 0) !== 1) return ARCUEID;
  return onNightBranch(name, flags) ? ARCUEID : CIEL;
}

// Under F058=1, whether the story is on the branch Ciel's line leaves by at 05_00_ARC05_3. The game itself goes by F053
// from day 6 (06_00_ARC06_1_3 and 06_00_ARC06_3_2 go on to Ciel's scenes only when it is 1). A rewind from the flowchart
// keeps F053, though, so it can still be 2 back on Ciel's line before that choice: on day 4, in BEFORE_NIGHTFALL and in
// Ciel's own scenes, until 05_01_CIEL05_1B sets it to 1. The branch never plays any of those.
function onNightBranch(name, flags) {
  if ((Number(flags?.F053) || 0) !== 2 || name.includes("CIEL")) return false;
  const day = dayOf(name);
  return day > 5 || (day === 5 && !BEFORE_NIGHTFALL.has(name));
}

export function dayOf(name) {
  const match = /^(\d\d)_/.exec(name || "");
  return match ? Number(match[1]) : null;
}

// The activity the app sends. The timer's start is now minus the play time: Discord then shows the whole time, live.
export function activityFor(name, index, split, playtimeMs, nowMs, previous = null, flags = {}) {
  const details = routeOf(name, index, split, previous, flags);
  if (!details) return null;
  const day = dayOf(name);
  const assets = { large_image: "tsukihime", large_text: "Tsukihime" };
  if (details === ARCUEID) Object.assign(assets, { small_image: "route_arc", small_text: ARCUEID });
  else if (details === CIEL) Object.assign(assets, { small_image: "route_ciel", small_text: CIEL });
  const activity = { details, start: Math.max(1, Math.floor((nowMs - playtimeMs) / 1000)), assets };
  if (details !== PROLOGUE && details !== SENSEI && day !== null) activity.state = `Day ${day}`;
  return activity;
}

// What makes two activities the same on the profile: the route, day and picture. The timer is left out (the app sends
// only a changed one, and the app in turn keeps the start it already sent for the same words).
export function activitySignature(activity) {
  if (!activity) return null;
  return JSON.stringify([activity.details, activity.state ?? null, activity.assets?.small_image ?? null]);
}

// The page's side. send(activity, force) is the desktop app's `presence` command; the returned promise may be ignored.
export function createPresence({
  vm, send = (activity, force) => (HOST ? HOST.call("presence", { activity, force }) : Promise.resolve()),
  now = Date.now, storage = globalThis.localStorage, hidden = () => !!globalThis.document?.hidden, flushMs = FLUSH_MS,
} = {}) {
  let enabled = false;
  let playtimeMs = readPlaytime(storage);
  let storedMs = playtimeMs;
  let lastTick = null;
  let lastFlush = now();
  let lastSignature = null;
  let lastRoute = null;   // for QACALL and STAFFROLL, which name no route themselves
  let lastShape = null;   // what the last activity was rebuilt from, for the unchanged frames to skip it
  let splitNames = null;  // the script list `splitAt` was found in
  let splitAt = -1;       // 03_00_ARC03_5B's place in that list

  const flush = () => {
    const value = Math.max(0, Math.floor(playtimeMs));
    if (value === storedMs) return;
    try { storage?.setItem(STORE, String(value)); storedMs = value; } catch { /* no room: the timer goes on from memory */ }
  };

  const tell = (activity, force = false) => {
    try { send(activity, force)?.catch?.(() => {}); } catch { /* the app is gone: nothing to do */ }
  };

  const clear = ({ force = false } = {}) => {
    lastShape = null;
    if (lastSignature === null && !force) return;
    lastSignature = null;
    tell(null, force);
  };

  const splitIndex = () => {
    const names = vm?.index?.names;
    if (names !== splitNames) {
      splitNames = names;
      splitAt = Array.isArray(names) ? names.indexOf(SPLIT) : -1;
    }
    return splitAt;
  };

  const refresh = ({ force = false } = {}) => {
    if (!enabled || hidden() || !vm?.running || vm.replay) { clear(); return; }
    const name = vm.script?.name;
    if (!name) { clear(); return; }
    const index = vm.scriptIndex;
    const split = splitIndex();
    const previous = lastRoute;
    const f058 = vm.vars?.F058;
    const f053 = vm.vars?.F053;
    if (!force && lastShape && lastShape.name === name && lastShape.index === index && lastShape.split === split &&
        lastShape.route === previous && lastShape.f058 === f058 && lastShape.f053 === f053) return;
    const activity = activityFor(name, index, split, playtimeMs, now(), previous, vm.vars);
    if (activity) lastRoute = activity.details;
    // The shape holds the route after it was rebuilt: a QACALL or STAFFROLL has no new route of its own to churn on.
    lastShape = { name, index, split, route: lastRoute, f058, f053 };
    const signature = activitySignature(activity);
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    tell(activity);
  };

  const tick = () => {
    const t = now();
    const visible = !hidden();
    const story = !!vm?.running && !vm.replay;
    if (!story) lastRoute = null;   // a new story or a save starts it again
    // A stall (or the computer waking) is not play: count at most a second of one step.
    if (story && visible && lastTick !== null) playtimeMs += Math.min(Math.max(0, t - lastTick), 1000);
    lastTick = visible ? t : null;
    if (t - lastFlush >= flushMs) { flush(); lastFlush = t; }
    if (!enabled) { clear(); return; }
    if (!story || !visible) { clear(); return; }
    refresh();
  };

  const setEnabled = (on) => {
    on = !!on;
    if (on === enabled) return;
    enabled = on;
    if (!on) { flush(); clear({ force: true }); return; }
    lastTick = now();
    refresh({ force: true });
  };

  // The page went out of sight (a hidden window or tab): save the time and take the activity down. Back in sight, the
  // story (if it still runs) goes up again with the time played so far, not the time that passed unseen.
  const visibility = (isHidden) => {
    if (isHidden) { flush(); lastTick = null; clear(); return; }
    lastTick = null;
    refresh();
  };

  // Leaving the page: save the time (the story may run again with the page kept for Back / Forward), and take the
  // activity down only if the switch is on. Turning it off has already cleared the profile; with it off nothing here
  // may reach the app, which would otherwise open Discord's pipe on a reload.
  const suspend = () => { flush(); if (enabled) clear({ force: true }); };

  return {
    tick, setEnabled, visibility, suspend, flush,
    clear: (options) => { clear(options); flush(); },
    refresh,
    get playtimeMs() { return playtimeMs; },
    get enabled() { return enabled; },
  };
}
