// Tests for the ready-made macros (macros/*.js), with Foundry stubbed.
// Each macro runs the way Foundry runs a Script macro: its code as the body
// of an async function whose parameters are the variables it is given (a
// door event's door, event, timing...; nothing when run by hand).
// From the module folder: node test/unit/macros/macros.test.mjs
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readMacro } from "../../../tools/build-pack.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const files = readdirSync(`${root}macros`).filter(f => f.endsWith(".js")).sort();
const source = Object.fromEntries(files.map(f => [f, readFileSync(`${root}macros/${f}`, "utf8")]));
let fail = 0;
const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const AsyncFunction = (async () => {}).constructor;

// ---------- a fake clock for setTimeout
let now = 0, timers = [];
globalThis.setTimeout = (fn, ms = 0) => { const t = { at: now + ms, fn }; timers.push(t); return t; };
globalThis.clearTimeout = t => { timers = timers.filter(x => x !== t); };
const flush = () => new Promise(r => setImmediate(r));
async function advance(ms) {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift(); now = t.at; await t.fn(); await flush();
  }
  now = end; await flush();
}

// ---------- Foundry stubs
let log;
const S = { CLOSED: 0, OPEN: 1, LOCKED: 2 };
function makeDoor(id, name, ds = S.CLOSED, extra = {}) {
  return { id, name, ds, door: 1, c: [0, 0, 200, 0], flags: {}, ...extra,
    getFlag(m, k) { return this.flags[k]; },
    async update(d) { log.updates.push({ id, ...d }); Object.assign(this, d); } };
}
let doors, api, gm, player;
function reset({ isGM = false, sequencer = true, tmfx = true } = {}) {
  now = 0; timers = [];
  log = { warn: [], info: [], chat: [], sounds: [], rattles: [], updates: [], solid: [], states: [], seq: [], filters: [] };
  gm = { id: "gm", name: "GM", isGM: true };
  player = { id: "p1", name: "Ann", isGM: false, character: { name: "Brisa" } };
  doors = [makeDoor("d1", "Front"), makeDoor("d2", "Gate 2"), makeDoor("d3", "Gate 3"), makeDoor("d4", "Airlock outer", S.OPEN)];
  api = {
    rattle: (id, o) => { log.rattles.push({ id, ...o }); return "Rattled"; },
    findDoor: n => doors.find(d => d.name.toLowerCase() === String(n).toLowerCase()) ?? null,
    doorName: id => doors.find(d => d.id === id)?.name ?? null,
    doorTiming: (id, opening) => opening ? { duration: 2000, bashes: [{ at: 300, strength: 0.4 }, { at: 900, strength: 0.8 }], blast: 1500 } : { duration: 1000, bashes: [], blast: null },
    isDoorMoving: () => false,
    setSolid: async (id, o) => { log.solid.push({ id, ...o }); },
    doorPieces: d => d.pieces ? { pieces: d.pieces } : null
  };
  // Like 1.47.17: a change this user may make applies at once (anyone may
  // open or close an unlocked door); anything else goes to the GM.
  api.setDoorState = async (id, state) => {
    const d = doors.find(x => x.id === id), ds = S[state.toUpperCase()];
    if (d.ds === ds) return `already ${state}`;
    const mine = game.user.isGM || (ds !== S.LOCKED && d.ds !== S.LOCKED);
    log.states.push({ id, state, toGM: !mine });
    if (mine) await d.update({ ds });
    return mine ? "done" : "sent to the GM";
  };
  globalThis.game = {
    modules: new Map([["slow-doors", { api, version: "1.47.34" }]]), user: isGM ? gm : player,
    users: [gm, player], macros: { getName: () => null }
  };
  globalThis.ui = { notifications: { warn: m => log.warn.push(m), info: m => log.info.push(m) } };
  globalThis.CONST = { WALL_DOOR_STATES: S };
  globalThis.CONFIG = { Wall: { doorSounds: { woodHeavy: { close: ["c1.ogg", "c2.ogg"] } } } };
  globalThis.foundry = { utils: { isNewerVersion: (a, b) => {
    const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false; } }, audio: { AudioHelper: { play: (o, push) => log.sounds.push({ src: o.src, push, at: now }) } } };
  globalThis.ChatMessage = { create: async m => log.chat.push(m), getSpeaker: () => ({}) };
  globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = globalThis.nextRoll ?? 10; return this; } async toMessage() {} };
  globalThis.canvas = { walls: { controlled: [] }, tokens: { placeables: [], controlled: [{ actor: { name: "Brisa", getRollData: () => ({}) } }] }, grid: { size: 100 } };
  delete globalThis.slowDoorsWind;
  if (sequencer) {
    // Records every chained call (effect(), file(), atLocation()...).
    globalThis.Sequence = class { constructor() {
      const rec = { calls: [], play: () => Promise.resolve() };
      const self = new Proxy(rec, { get: (t, k) => k in t ? t[k] : (...a) => { t.calls.push([k, ...a]); return self; } });
      log.seq.push(rec); return self; } };
    globalThis.Sequencer = { Database: { entryExists: () => true }, EffectManager: {
      active: [], ended: [],
      getEffects({ name }) { return this.active.filter(n => n === name); },
      async endEffects({ name }) { this.ended.push(name); this.active = this.active.filter(n => n !== name); } } };
  } else { delete globalThis.Sequence; delete globalThis.Sequencer; }
  if (tmfx) globalThis.TokenMagic = { addFilters: async (o, p) => log.filters.push(["add", o.id, p[0].filterId]), deleteFilters: async (o, id) => log.filters.push(["delete", o.id, id]) };
  else delete globalThis.TokenMagic;
}
// Run a macro file with these variables (as a door event would give them).
// Like Foundry: speaker, actor, token, character and scope first, then each
// scope key, and the macro's code inside a block so its own const/let can
// share a name with a variable it's given.
async function run(file, scope = {}) {
  const fixed = ["speaker", "actor", "token", "character", "scope"];
  const names = Object.keys(scope).filter(n => !fixed.includes(n));
  const fn = new AsyncFunction(...fixed, ...names, `{${source[file]}\n}`);
  const result = await fn({}, null, scope.token ?? null, null, scope, ...names.map(n => scope[n]));
  await flush();
  return result;
}
const ev = (doorDoc, event, more = {}) => ({ door: doorDoc, wall: null, event, user: game.user, token: null, ...more });

// ---------- every macro: header, code, no V13 leftovers
const DOOR_EVENTS = (() => {
  const sd = `${root}slow-doors.js`;
  const m = existsSync(sd) && readFileSync(sd, "utf8").match(/const DOOR_EVENTS = \[([^\]]*)\]/);
  return m ? m[1].split(",").map(s => s.trim().replace(/"/g, "")) : ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast", "locked"];
})();
const covered = new Set();
for (const f of files) {
  const { meta, problems } = readMacro(f, source[f]);
  ok(!problems.length, `${f}: ${problems.join("; ")}`);
  meta.events.forEach(e => covered.add(e));
  ok(source[f].startsWith("// Slow Doors macro: "), `${f} starts with the house header`);
  try { new AsyncFunction(source[f]); } catch (err) { ok(false, `${f} doesn't parse: ${err.message}`); }
  ok(!/(^|[^.])\bAudioHelper\.play/.test(source[f]), `${f}: use foundry.audio.AudioHelper`);
  ok(!/\b(getProperty|setProperty|mergeObject|duplicate)\(|new Dialog\(|\bsetInterval\(/.test(source[f]), `${f}: V13 leftover or setInterval`);
  ok(/ui\.notifications\.warn\(.Slow Doors 1\.47\.\d+ or later/.test(source[f]), `${f}: friendly version check`);
  // Never redeclare a variable a macro is given (Foundry's or a door event's).
  const clash = source[f].match(/^(?:const|let|var)\s+(speaker|actor|token|character|scope|args|door|wall|event|user|timing|doors|action)\b/m);
  ok(!clash, `${f} redeclares "${clash?.[1]}"`);
}
for (const e of DOOR_EVENTS) ok(covered.has(e), `some macro is for the ${e} event`);

// ---------- run by hand with nothing selected: a warning, no error
for (const f of files) {
  reset();
  canvas.tokens.controlled = [];
  try { await run(f); } catch (err) { ok(false, `${f} by hand threw: ${err.message}`); }
  ok(log.warn.length + log.info.length > 0 || f === "chain-reaction.js", `${f} by hand with nothing selected says something`);
  timers = [];
}

// ---------- Knock
reset(); await run("knock.js", ev(doors[0], "locked")); await advance(1000);
ok(log.rattles.length === 1 && log.sounds.length === 3 && log.sounds.every(s => s.push), "knock: one shudder, three knocks for everyone");
ok(log.chat.length === 1 && log.chat[0].whisper[0] === "gm" && /Ann knocks on Front|Brisa knocks on Front/.test(log.chat[0].content), "knock: the GM hears who knocked");
reset({ isGM: true }); await run("knock.js", ev(doors[0], "locked")); ok(!log.chat.length, "knock: no whisper when the GM knocks");

// ---------- Pick the lock
doors = null;
reset(); doors[0].ds = S.LOCKED; globalThis.nextRoll = 20; await run("pick-the-lock.js", ev(doors[0], "locked"));
ok(log.states[0]?.state === "closed" && log.states[0].toGM, "pick: a player's success sends the unlock to the GM");
reset({ isGM: true }); doors[0].ds = S.LOCKED; await run("pick-the-lock.js", ev(doors[0], "locked"));
ok(doors[0].ds === S.CLOSED, "pick: the GM's success unlocks at once");
reset(); doors[0].ds = S.LOCKED; globalThis.nextRoll = 3; await run("pick-the-lock.js", ev(doors[0], "locked"));
ok(log.rattles.length === 1 && doors[0].ds === S.LOCKED, "pick: a failure rattles");

// ---------- Bash it down
reset({ isGM: true }); doors[0].ds = S.LOCKED; globalThis.nextRoll = 25; await run("bash-it-down.js", ev(doors[0], "locked"));
ok(doors[0].ds === S.OPEN, "bash: a success opens it");
reset(); doors[0].ds = S.LOCKED; globalThis.nextRoll = 2; await run("bash-it-down.js", ev(doors[0], "locked"));
ok(log.sounds.length === 1 && log.rattles.length === 1 && log.seq.some(s => s.calls.some(c => c[0] === "shake")), "bash: a failure thuds, rattles and shakes");

// ---------- Bash sounds
reset(); await run("bash-sounds.js", ev(doors[0], "opening", { timing: api.doorTiming("d1", true) })); await advance(3000);
ok(log.sounds.map(s => s.at).join() === "300,900", "bash sounds: a thud on each bash (no BOOM file set)");
ok(log.seq.filter(s => s.calls.some(c => c[0] === "shake")).length === 3, "bash sounds: shakes on each bash and the blast");

// ---------- Auto-close
reset(); doors[0].ds = S.OPEN; await run("auto-close.js", ev(doors[0], "opened")); await advance(3000);
await run("auto-close.js", ev(doors[0], "opened")); await advance(4000);
ok(doors[0].ds === S.OPEN, "auto-close: a newer opening restarts the wait");
await advance(3000); ok(doors[0].ds === S.CLOSED && log.updates.length === 1, "auto-close: closes once, after the delay");

// ---------- Chain reaction
reset(); doors[2].ds = S.LOCKED; await run("chain-reaction.js", ev(doors[0], "opened")); await advance(2000);
ok(doors[1].ds === S.OPEN && log.states.find(x => x.id === "d3")?.toGM, "chain: opens the next; a locked one goes to the GM");
ok(log.updates[0].id === "d2", "chain: in order");
reset(); doors[1].ds = S.OPEN; await run("chain-reaction.js", ev(doors[0], "closed")); await advance(2000);
ok(doors[1].ds === S.CLOSED && doors[2].ds === S.CLOSED && log.updates.length === 1, "chain: closes, skipping doors already shut");

// ---------- Mind the door
reset();
const tk = (name, x, y, more = {}) => ({ name, center: { x, y }, w: 100, h: 100, visible: true, document: { hidden: false }, ...more });
canvas.tokens.placeables = [tk("Brisa", 100, 30), tk("Far", 100, 400), tk("Sneak", 50, 0, { document: { hidden: true } })];
await run("mind-the-door.js", ev(doors[0], "closing", { timing: { duration: 1000 } }));
ok(log.chat.length === 1 && /Brisa/.test(log.chat[0].content) && !/Sneak|Far/.test(log.chat[0].content), "mind the door: warns about visible tokens in the doorway only");
await advance(1000); ok(log.chat.length === 2 && /Brisa is caught/.test(log.chat[1].content), "mind the door: says who got caught");

// ---------- Relock on close
reset({ isGM: true }); await run("relock-on-close.js", ev(doors[0], "closed")); await advance(500);
ok(doors[0].ds === S.LOCKED, "relock: the GM's close locks it");
reset(); await run("relock-on-close.js", ev(doors[0], "closed")); await advance(500);
ok(log.states[0]?.state === "locked" && log.states[0].toGM, "relock: a player's close sends the lock to the GM");

// ---------- Airlock cycle
reset(); await run("airlock-cycle.js", ev(doors[0], "opening"));
ok(doors[3].ds === S.CLOSED, "airlock: the partner closes");

// ---------- Cage
reset(); await run("cage.js", ev(doors[0], "opened")); ok(log.solid[0]?.ring === true, "cage: switches the Closed Ring on");
reset(); doors[0].flags.fragmentRing = true; await run("cage.js", ev(doors[0], "opened"));
ok(log.solid[0]?.ring === false && Sequencer.EffectManager.ended[0] === "slow-doors-ring-d1", "cage: and off, clearing the ring's glow");
reset(); game.modules.get("slow-doors").version = "1.47.33"; await run("cage.js", ev(doors[0], "opened"));
ok(!log.solid.length && /1\.47\.34/.test(log.warn[0]), "cage: the ring needs 1.47.34");


// ---------- Closed ring
const ringPieces = () => ({ pieces: [0, 90, 180, 270].map(deg => {
  const a = deg * Math.PI / 180, b = a + 0.6;   // each piece covers 0.6 rad of the circle
  return { segment: [100 + 100 * Math.cos(a), 100 * Math.sin(a), 100 + 100 * Math.cos(b), 100 * Math.sin(b)] }; }) });
reset(); Object.assign(doors[0], ringPieces()); doors[0].flags.fragmentRing = true;
await run("closed-ring.js", ev(doors[0], "opened"));
const ringSeq = log.seq.at(-1)?.calls ?? [];
const shapes = ringSeq.filter(c => c[0] === "shape");
ok(shapes.filter(c => c[1] === "circle").length === 1 && shapes.filter(c => c[1] === "polygon").length === 4, "closed ring: a floor circle and one fence band per gap");
ok(Math.abs(shapes[0][2].radius - 100) < 1, "closed ring: radius read from the pieces");
ok(ringSeq.filter(c => c[0] === "name").every(c => c[1] === "slow-doors-ring-d1") && ringSeq.filter(c => c[0] === "persist").length === 5, "closed ring: every part named and persistent");
const band = shapes.find(c => c[1] === "polygon")[2].points;
ok(band.every(([x, y]) => Math.abs(Math.hypot(x, y) - 100) < 25), "closed ring: fence points sit on the ring, relative to its middle");
ok(Sequencer.EffectManager.ended.length === 1, "closed ring: clears an old ring first");
await run("closed-ring.js", ev(doors[0], "closing")); ok(Sequencer.EffectManager.ended.length === 2, "closed ring: Closing ends it");
reset(); Object.assign(doors[0], ringPieces()); await run("closed-ring.js", ev(doors[0], "opened")); ok(!log.seq.length, "closed ring: nothing when the ring is off");
reset(); Object.assign(doors[0], ringPieces()); doors[0].flags.fragmentRing = true; Sequencer.EffectManager.active = ["slow-doors-ring-d1"];
canvas.walls.controlled = [{ document: doors[0] }]; await run("closed-ring.js"); ok(!log.seq.length && Sequencer.EffectManager.ended.length === 1, "closed ring: by hand, switches a showing ring off");
reset({ sequencer: false }); await run("closed-ring.js", ev(doors[0], "opened")); ok(/needs the Sequencer/.test(log.warn[0]), "closed ring: says Sequencer is needed");

// ---------- Door control (MATT arguments, execute scope, permissions)
reset({ isGM: true }); await run("door-control.js", { args: ["Gate 2", "open"] }); ok(doors[1].ds === S.OPEN, "door control: MATT-style arguments");
reset({ isGM: true }); await run("door-control.js", { doors: ["Front", "Gate 3"], action: "lock" }); ok(doors[0].ds === S.LOCKED && doors[2].ds === S.LOCKED, "door control: execute({ doors, action })");
reset(); doors[0].ds = S.LOCKED; await run("door-control.js", { doors: "Front", action: "unlock" });
ok(log.states[0]?.toGM && !log.warn.length, "door control: a player's unlock goes to the GM");
reset({ isGM: true }); doors[3].ds = S.OPEN; await run("door-control.js", { doors: "Airlock outer", action: "unlock" }); ok(doors[3].ds === S.OPEN, "door control: unlocking an open door leaves it open");
reset(); doors[0].ds = S.LOCKED; await run("door-control.js", { doors: "Front", action: "toggle" }); ok(doors[0].ds === S.LOCKED && !log.warn.length, "door control: toggle leaves a locked door");

// ---------- Alarm
reset(); await run("alarm.js", ev(doors[0], "proximity")); ok(!log.sounds.length, "alarm: a proximity close doesn't set it off");
doors[0].ds = S.OPEN; await run("alarm.js", ev(doors[0], "proximity")); await advance(3000);
ok(log.sounds.length === 3 && log.seq.length === 1 && log.chat.length === 1, "alarm: sound, light, whisper");
await run("alarm.js", ev(doors[0], "proximity")); await advance(3000); ok(log.sounds.length === 3, "alarm: cooldown");

// ---------- Blast aftermath
reset(); await run("blast-aftermath.js", ev(doors[0], "blast"));
const blastFiles = log.seq[0]?.calls.filter(c => c[0] === "file").map(c => c[1]) ?? [];
ok(blastFiles.length === 2 && log.seq[0].calls.some(c => c[0] === "shake"), "blast aftermath: flash, smoke and a shake");
reset({ sequencer: false }); await run("blast-aftermath.js", ev(doors[0], "blast")); ok(/needs the Sequencer/.test(log.warn[0]), "blast aftermath: says Sequencer is needed");

// ---------- Glitching door
reset(); await run("glitching-door.js", ev(doors[0], "opening", { timing: { duration: 1500 } }));
ok(log.seq[0]?.calls.filter(c => c[0] === "stretchTo").length === 3, "glitch: three crackles across the doorway");
ok(log.seq[0].calls.filter(c => c[0] === "delay").every(c => c[1] <= 1200), "glitch: while the door moves");

// ---------- Decontamination
reset(); await run("decontamination.js", ev(doors[0], "passThrough", { token: { object: { id: "t1" } } })); await advance(3000);
ok(log.filters.map(f => f[0]).join() === "add,delete" && log.filters[1][2] === "slowDoorsDecon", "decon: glow on, then off");
reset({ tmfx: false }); await run("decontamination.js", ev(doors[0], "passThrough", { token: { object: { id: "t1" } } })); ok(/Token Magic/.test(log.warn[0]), "decon: says Token Magic is needed");

// ---------- Door in the wind
reset(); canvas.walls.controlled = [{ id: "d1", document: doors[0] }, { id: "d2", document: doors[1] }];
await run("door-in-the-wind.js"); await advance(30000);
const gusts = log.rattles.length;
ok(gusts > 3 && globalThis.slowDoorsWind, "wind: gusts keep coming");
await run("door-in-the-wind.js"); await advance(30000);
ok(log.rattles.length === gusts && !globalThis.slowDoorsWind, "wind: running it again stops it");

console.log(fail ? `${fail} failed` : `macros: all passed (${files.length} macros)`);
process.exitCode = fail ? 1 : 0;
