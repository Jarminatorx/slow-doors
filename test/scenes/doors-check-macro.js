// Slow Doors – Doors guided test: one scene for each thing a door does. Build it with
// `npx foundry-test guide test/scenes/doors-check-macro.js` (`--only <key>` builds one scene again).
(async () => {
  const test = "Slow Doors – Doors";
  if (!game.user.isGM) return ui.notifications.warn(`${test}: GM only.`);
  const guided = game.modules.get("guided-test");
  if (!guided?.active) return ui.notifications.error(`${test}: needs the Guided Test module, which foundry-test installs in test worlds. Build it with npx foundry-test guide.`);
  if (!game.modules.get("slow-doors")?.active) return ui.notifications.error(`${test}: Slow Doors is off in this world.`);
  const wallProfile = game.modules.get("wall-profile")?.api;
  if (!wallProfile) return ui.notifications.error(`${test}: Wall Profile is off in this world.`);

  // The paused banner covers the middle of every view.
  if (game.paused) game.togglePause(false, { broadcast: true });

  const g = 100, sq = n => n * g;
  const S = CONST.EDGE_SENSE_TYPES ?? CONST.WALL_SENSE_TYPES, M = CONST.WALL_MOVEMENT_TYPES ?? S;
  const { DOOR } = CONST.WALL_DOOR_TYPES, { CLOSED, OPEN, LOCKED } = CONST.WALL_DOOR_STATES;
  const mark = id => ({ "guided-test": { id } });
  const wall = (x0, y0, x1, y1, more = {}) => ({ c: [sq(x0), sq(y0), sq(x1), sq(y1)], move: M.NORMAL, sight: S.NORMAL, light: S.NORMAL, sound: S.NORMAL, ...more });
  const door = (id, type, [x0, y0, x1, y1], { image, flags = {}, ds = CLOSED, ...animation } = {}) => wall(x0, y0, x1, y1, {
    door: DOOR, ds, flags: { "slow-doors": { enabled: true, passThrough: false, proximity: false, ...flags }, ...mark(id) },
    animation: { type, duration: 1000, ...(image ? { texture: `modules/slow-doors/assets/samples/${image}.webp` } : {}), ...animation }
  });
  const label = (text, x, y, width = 280, size = 24) => ({ x: sq(x), y: sq(y), shape: { type: "r", width, height: 40 }, strokeWidth: 0, fillType: 0, text, fontSize: size, textColor: "#ffffff", interface: true });
  const token = (id, name, x, y, more = {}) => ({
    name, x: sq(x), y: sq(y), width: 1, height: 1, displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS,
    texture: { src: "icons/svg/mystery-man.svg", tint: "#ff6a3d" }, sight: { enabled: false }, flags: mark(id), ...more
  });
  const viewer = (x, y) => token("viewer", "Player POV", x, y, { texture: { src: "icons/svg/eye.svg", tint: "#ff6a3d" }, sight: { enabled: true, range: 0 } });
  const room = (width, height, { vision = false, dark = false } = {}) => ({
    width: sq(width), height: sq(height), padding: 0, backgroundColor: "#5a5a5a", grid: { size: g, distance: 5, units: "ft" },
    tokenVision: vision, fog: { mode: CONST.FOG_EXPLORATION_MODES.DISABLED }, environment: { darknessLevel: dark ? 1 : 0, globalLight: { enabled: !dark } }
  });
  const outline = (w, h) => [wall(0, 0, w, 0), wall(w, 0, w, h), wall(w, h, 0, h), wall(0, h, 0, 0)];

  const pan = (x, y, scale = 1) => ({ do: "pan", x: sq(x), y: sq(y), scale });
  const see = (x, y) => ({ do: "viewer", id: "viewer", x: sq(x), y: sq(y) });
  const set = (id, changes) => ({ do: "update", type: "Wall", id, changes });
  const state = (id, ds) => set(id, { ds });
  const flag = (id, changes) => set(id, { flags: { "slow-doors": changes } });
  const opens = id => [{ label: "Open the door", actions: [state(id, OPEN)], back: { label: "Shut the door", actions: [state(id, CLOSED)] } }];
  const shuts = id => [{ label: "Shut the door", actions: [state(id, CLOSED)], back: { label: "Open the door", actions: [state(id, OPEN)] } }];
  const put = (x, y) => ({ do: "viewer", id: "walker", x: sq(x), y: sq(y) });
  const base = [{ do: "setting", key: "slow-doors.globalDisable", value: false }];

  const FIND = `const by = (type, id) => canvas.scene.getEmbeddedCollection(type).find(d => d.flags["guided-test"]?.id === id);
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const states = ["shut", "open", "locked"];`;
  const walk = (label, x, y, after = "", from = null) => ({ label, js: `${FIND} const t = by("Token", "walker");${from === null ? "" : ` await t.move([{ x: ${sq(x)}, y: ${sq(from)}, action: "displace" }]);`}
    await t.move([{ x: ${sq(x)}, y: ${sq(y)}, action: "walk" }]); for (let waited = 0; t.y !== ${sq(y)} && waited < 4000; waited += 100) await pause(100); ${after || "return `The walker stands at row ${Math.round(t.y / 10) / 10}.`;"}` });

  const TYPES = [
    ["swing", "swing-oak-iron"], ["swivel", "swing-painted-panel"], ["slide", "slide-steel"], ["ascend", "ascend-portcullis"], ["descend", "descend-stone-slab"],
    ["curtains", "curtains-velvet"], ["louvres", "louvres-wood"], ["iris", "iris-brass"], ["garage", "garage-steel"],
    ["blast", "blast-vault"], ["revolving", "revolving-brass"], ["airlock", "airlock-hull"], ["scifi", "scifi-cyan"]
  ];
  const spot = n => [1 + (n % 4) * 4, 2.5 + Math.floor(n / 4) * 4];
  const every = ds => TYPES.map(([type]) => state(type, ds));
  const OPEN_EVERY = { label: "Open every door", actions: every(OPEN), back: { label: "Shut every door", actions: every(CLOSED) } };
  const AT_TYPES = pan(2.6, 9, 0.45);
  const types = {
    key: "types", title: "Every door type", data: room(16, 17),
    make: async scene => {
      await scene.createEmbeddedDocuments("Drawing", TYPES.map(([type], n) => label(type, spot(n)[0] - 0.4, spot(n)[1] - 2.1, 280, 40)));
      await scene.createEmbeddedDocuments("Wall", TYPES.map(([type, image], n) => {
        const [x, y] = spot(n);
        return door(type, type, [x, y, x + 2, y], { image, duration: 1500, flags: { blastRadius: 5 } });
      }));
    },
    baseline: [...base, ...every(CLOSED)],
    steps: [
      {
        title: "Every door shut", did: "Opened a scene with one door of each of the thirteen types, and shut them all.", you: "Wait two seconds for the doors to stop. Open every door and Shut every door show each one move.",
        look: "The picture on each doorway, under its name.",
        pass: "All thirteen show a picture across their doorway. The revolving door shows as a round drum and the airlock as a curved shell.",
        fail: "A doorway is empty, or shows a door part-way open.", setup: [AT_TYPES], hold: 4, press: [OPEN_EVERY]
      },
      {
        title: "Every door opens", did: "Shut every door.", you: "Press Open every door and watch for a second and a half.",
        look: "Each door while it moves.",
        pass: "Every door moves over about a second and a half, each in its own way. The revolving door turns to the next wing.",
        fail: "A door jumps to its end, stays shut, or shows two pictures at once.", setup: [AT_TYPES], hold: 4, press: [OPEN_EVERY]
      },
      {
        title: "Every door shuts again", did: "Opened every door.", you: "Wait two seconds for the doors to stop. Press Shut every door.",
        look: "Each doorway once the doors stop.",
        pass: "All thirteen look as they did in the first check. Blast snaps back at once.",
        fail: "A picture is missing, sits away from its doorway, or leaves pieces behind.",
        press: [{ label: "Shut every door", actions: every(CLOSED), back: { label: "Open every door", actions: every(OPEN) } }], setup: [AT_TYPES, ...every(OPEN)], hold: 4
      }
    ]
  };

  const AT_ROOM = pan(5.5, 6);
  const north = [token("a", "A", 6, 2), token("b", "B", 4.3, 2)];
  const sight = {
    key: "sight", title: "Sight at a swinging door", data: room(14, 11, { vision: true }),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [...outline(14, 11), wall(0, 5, 6, 5), wall(8, 5, 14, 5), door("door", "swing", [6, 5, 8, 5], { image: "swing-oak-iron", duration: 3000 })]);
      await scene.createEmbeddedDocuments("Token", [...north, viewer(8.5, 8)]);
    },
    baseline: [...base, state("door", CLOSED), see(8.5, 8)],
    steps: [
      {
        title: "A shut door hides the room", did: "Opened a room cut in two by a wall with a swing door, and shut the door. You look through the Player POV token, south of the wall.", you: "Look while the door is shut. Open the door shows what it hides, and Shut the door hides it again.",
        look: "The half of the room north of the wall.", pass: "With the door shut, the north half is black, and tokens A and B are hidden.", fail: "Any floor or token shows north of the shut door.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The view opens with the door", did: "Shut the door.", you: "Press Open the door and watch it for three seconds.",
        look: "The floor north of the doorway.", pass: "The view starts as a narrow strip at the right of the doorway and widens as the leaf turns.", fail: "The whole view opens at once, or shows through the moving leaf.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The view closes with the door", did: "Opened the door.", you: "Wait until the door stands open, three seconds. Press Shut the door and watch it.",
        look: "The floor north of the doorway while the door shuts.", pass: "The view narrows with the leaf and goes black as the door meets its frame.", fail: "The view goes black while the door still stands open, or stays after it is shut.", setup: [AT_ROOM, state("door", OPEN)], hold: 5, press: shuts("door")
      }
    ]
  };

  const reveal = {
    key: "reveal", title: "Reveals: Garage and Iris", data: room(16, 11, { vision: true }),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [...outline(16, 11), wall(0, 6, 3, 6), wall(6, 6, 10, 6), wall(12, 6, 16, 6),
        door("garage", "garage", [3, 6, 6, 6], { image: "garage-steel", duration: 3000 }), door("iris", "iris", [10, 6, 12, 6], { image: "iris-brass", duration: 3000 })]);
      await scene.createEmbeddedDocuments("Token", [viewer(4, 8.5)]);
    },
    baseline: [...base, state("garage", CLOSED), state("iris", CLOSED)],
    steps: [
      {
        title: "A garage door uncovers the room from the doorway out", did: "Put the Player POV token south of the garage door, and shut the door.", you: "Press Open the door and watch it for three seconds.",
        look: "The floor north of the garage door.", pass: "The seen floor starts at the doorway and grows north as the door rises.", fail: "The whole view north opens at once, or grows from side to side as a swinging door's does.", setup: [see(4, 8.5), pan(3, 6)], hold: 5, press: opens("garage")
      },
      {
        title: "An iris opens a round view", did: "Moved the Player POV token south of the iris, and shut the iris.", you: "Press Open the door and watch the iris for three seconds.",
        look: "The floor north of the iris while it opens.", pass: "At first the seen floor ends in a curve. It grows from the middle of the doorway until the whole view is open.", fail: "The view has no curved edge, or opens at once.", setup: [see(10.5, 8.5), pan(9.5, 6)], hold: 5, press: opens("iris")
      }
    ]
  };

  const light = {
    key: "light", title: "Light at a swinging door", data: room(14, 11, { vision: true, dark: true }),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [...outline(14, 11), wall(0, 5, 6, 5), wall(8, 5, 14, 5), door("door", "swing", [6, 5, 8, 5], { image: "swing-oak-iron", duration: 3000 })]);
      await scene.createEmbeddedDocuments("AmbientLight", [{ x: sq(7), y: sq(2.5), walls: true, config: { dim: 45, bright: 25, color: "#ffcf8a", alpha: 0.4 } }]);
      await scene.createEmbeddedDocuments("Token", [viewer(10, 8)]);
    },
    baseline: [...base, state("door", CLOSED), see(10, 8)],
    steps: [
      {
        title: "A shut door stops the light", did: "Opened a dark room cut in two, with a lamp north of the wall, and shut the door. You look through the Player POV token, which has no darkvision.", you: "Look while the door is shut. Open the door lets the light in, and Shut the door stops it again.",
        look: "The floor south of the wall.", pass: "With the door shut, the south half is black.", fail: "Light shows south of the shut door.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The light comes in with the door", did: "Shut the door.", you: "Press Open the door and watch it for three seconds.",
        look: "The floor south of the doorway.", pass: "The lit floor starts narrow and widens as the leaf turns.", fail: "The full light falls at once, or shines through the leaf.", setup: [AT_ROOM], hold: 5, press: opens("door")
      }
    ]
  };

  const through = {
    key: "walk", title: "Walking through shut doors", data: room(16, 11),
    make: async scene => {
      await scene.createEmbeddedDocuments("Drawing", [label("Curtains", 1.1, 1.2), label("Swing, Walk Through on", 5.1, 1.2), label("Revolving", 9.1, 1.2)]);
      await scene.createEmbeddedDocuments("Wall", [wall(0, 5, 1.5, 5), wall(3.5, 5, 5.5, 5), wall(7.5, 5, 9.5, 5), wall(11.5, 5, 16, 5),
        door("curtains", "curtains", [1.5, 5, 3.5, 5], { image: "curtains-velvet", flags: { passThrough: true } }),
        door("swing", "swing", [5.5, 5, 7.5, 5], { image: "swing-oak-iron", flags: { passThrough: true, echo: 2 } }),
        door("revolving", "revolving", [9.5, 5, 11.5, 5], { image: "revolving-brass", flags: { passThrough: true } })]);
      await scene.createEmbeddedDocuments("Token", [token("walker", "Walker", 2, 7)]);
    },
    baseline: [...base, ...["curtains", "swing", "revolving"].map(id => state(id, CLOSED)), pan(3, 5.5, 0.75)],
    steps: [["Curtains part round a token", 2, "The curtains.", "The fabric bulges round the walker and hangs still again after it.", "The fabric stays still, or stays pushed aside."],
      ["A swing door is pushed and swings back", 6, "The swing door.", "The door swings north ahead of the walker, swings back past shut and settles.", "The door stays still, or stays open."],
      ["A revolving door turns one wing", 10, "The wings inside the drum.", "The wings turn once as the walker goes through, then stop.", "The wings stay still, or the walker stops at the drum."]
    ].map(([title, x, look, pass, fail]) => ({
      title, did: "Put the walker south of the doorway. The door is shut.", you: "Press Walk north and watch.", look, pass: `${pass} The line under the button says row 2.`, fail,
      setup: [put(x, 7)], run: [walk("Walk north", x, 2, "", 7)]
    }))
  };

  const near = {
    key: "proximity", title: "A door that opens when a token is near", data: room(14, 11),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [wall(0, 5, 6, 5), wall(8, 5, 14, 5), door("scifi", "scifi", [6, 5, 8, 5], { image: "scifi-cyan", duration: 750, flags: { proximity: true, proximityDistance: 10, blastRadius: 5 } })]);
      await scene.createEmbeddedDocuments("Token", [token("walker", "Walker", 6.5, 9)]);
    },
    baseline: [...base, put(6.5, 9), state("scifi", CLOSED), AT_ROOM],
    steps: [{
      title: "It opens as the walker comes and shuts as it leaves", did: "Shut a sci-fi door that opens within 10 ft, and put the walker 20 ft south of it.", you: "Press Walk up to the door. Once it is open, press Walk away.",
      look: "The line under each button, and the door.", pass: "The first line says the door is open, and the second says it is shut.", fail: "The first line says shut, or the second says open.", setup: [],
      run: [["Walk up to the door", 6], ["Walk away", 9]].map(([text, y]) => walk(text, 6.5, y, `await pause(2500); return "The door is " + states[by("Wall", "scifi").ds] + ".";`))
    }]
  };

  const locked = {
    key: "locked", title: "Locked, busy and destroyed doors", data: room(14, 11),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [wall(0, 5, 6, 5), wall(8, 5, 9, 5), wall(11, 5, 14, 5), door("door", "slide", [6, 5, 8, 5], { image: "slide-steel", duration: 2000 }),
        door("destroyed", "slide", [9, 5, 11, 5], { image: "slide-steel", flags: { destroyed: true } })]);
      await scene.createEmbeddedDocuments("Token", [token("walker", "Walker", 9.5, 7)]);
    },
    baseline: [...base, state("door", CLOSED), put(9.5, 7), AT_ROOM],
    steps: [
      {
        title: "A locked door rattles", did: "Shut the door and locked it.", you: "Wait until the door stands still, then press Rattle the door.",
        look: "The door in its frame.", pass: "The door shakes a little, twice, and stays shut.", fail: "The door stays still, or opens.", setup: [state("door", LOCKED)], hold: 5,
        run: [{ label: "Rattle the door", js: `${FIND} return game.modules.get("slow-doors").api.rattle(by("Wall", "door").id);` }]
      },
      {
        title: "A moving door ignores clicks", did: "Shut the door. Lock while moving is on.", you: "Press Open the door, then click the door's icon within two seconds, while the door moves.",
        look: "The door's icon, and the door.", pass: "The icon is dark while the door moves, and the door goes on opening.", fail: "The icon stays bright, or the click turns the door back.", setup: [], hold: 5, press: opens("door")
      },
      {
        title: "A destroyed door lets a token through", did: "Put the walker south of the right-hand doorway. Its door is shut, with Destroyed ticked.", you: "Press Walk north.",
        look: "The right-hand doorway, and the line under the button.", pass: "The doorway has no picture, and the line says row 2.", fail: "The door's picture shows, or the line says a row above 4.", setup: [], hold: 4,
        run: [walk("Walk north", 9.5, 2, "", 7)]
      }
    ]
  };

  const events = {
    key: "events", title: "Door events", data: room(14, 11),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [door("door", "blast", [6, 5, 8, 5], { image: "blast-vault", duration: 1500, flags: { blastRadius: 5 } })]);
    },
    baseline: [...base, state("door", CLOSED), AT_ROOM],
    steps: [{
      title: "A blast door tells macros what happens, in order", did: "Shut a blast door that takes a second and a half to open.", you: "Press Open the door and wait three seconds.",
      look: "The lines under the button.", pass: "Three lines, in this order: opening near 0 ms, blast before 1500 ms, opened near 1500 ms.", fail: "A line is missing, repeated or out of order.", setup: [],
      run: [{ label: "Open the door", js: `${FIND} const door = by("Wall", "door"), seen = [];
        if (door.ds !== 0) { await door.update({ ds: 0 }); await pause(2000); }
        const start = performance.now();
        const hooks = ["opening", "blast", "opened"].map(name => [name, Hooks.on("slowDoors." + name, d => { if (d.id === door.id) seen.push(name + " at " + Math.round(performance.now() - start) + " ms"); })]);
        await door.update({ ds: 1 }); await pause(2500); hooks.forEach(([name, id]) => Hooks.off("slowDoors." + name, id)); return seen.join("\\n");` }]
    }]
  };

  const fly = to => `${FIND} const t = by("Token", "walker"); await t.update({ elevation: 0 }, { animate: false }); await t.move([{ x: t.x, y: t.y, elevation: ${to} }]); await pause(1500); return "Elevation " + Math.round(t.elevation * 10) / 10 + " ft.";`;
  const ceiling = {
    key: "ceiling", title: "A roof that holds tokens", data: room(14, 11),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [door("door", "revolving", [5.5, 5, 8.5, 5], { image: "revolving-brass", flags: { ceiling: true, ceilingHolds: true, doorBottom: 0, doorTop: 10 } })]);
      await scene.createEmbeddedDocuments("Token", [token("walker", "Walker", 6.5, 4.5)]);
    },
    // A held roof would catch a walker coming down from above it.
    baseline: [...base, flag("door", { ceilingHolds: false }), { do: "update", type: "Token", id: "walker", changes: { elevation: 0 } }, flag("door", { ceilingHolds: true }), AT_ROOM],
    steps: [
      {
        title: "The roof stops a rising token", did: "Put the walker inside a revolving door whose roof is at 10 ft and holds tokens.", you: "Press Fly up to 30 ft.",
        look: "The line under the button.", pass: "The elevation is above 0 and below 10 ft, and a warning says the ceiling stopped the walker.", fail: "The line says 30 ft or 0 ft.", setup: [], run: [{ label: "Fly up to 30 ft", js: fly(30) }]
      },
      {
        title: "With Ceiling Holds Tokens off it rises through", did: "Turned Ceiling Holds Tokens off.", you: "Press Fly up to 30 ft.",
        look: "The line under the button.", pass: "The line says 30 ft.", fail: "The line says any other height.", setup: [flag("door", { ceilingHolds: false })], run: [{ label: "Fly up to 30 ft", js: fly(30) }]
      }
    ]
  };

  const slats = n => ({ do: "field", name: "flags.slow-doors.bars", value: n });
  const windowScene = {
    key: "window", title: "The wall window", data: room(14, 11),
    make: async scene => { await scene.createEmbeddedDocuments("Wall", [door("door", "louvres", [6, 3, 9, 3], { image: "louvres-wood", duration: 250 })]); },
    baseline: [...base, flag("door", { bars: 0 }), state("door", OPEN), pan(4, 5)],
    steps: [
      {
        title: "Slow Doors sits under Door Animation", did: "Opened the door's wall window.", you: "Scroll the window down.",
        look: "The sections of the window.", pass: "Name, Wall Coordinates and Levels stay at the top. Slow Doors is the first section under Door Animation.", fail: "The Slow Doors section is missing or sits elsewhere.", setup: [{ do: "sheet", type: "Wall", id: "door" }],
        press: [{ label: "Close the window", actions: [{ do: "close" }], back: { label: "Open the window", actions: [{ do: "sheet", type: "Wall", id: "door" }] } }]
      },
      {
        title: "A change shows on the door at once", did: "Opened a louvre door and its wall window.", you: "Press Four slats, then Twelve slats. Leave Update Wall alone.",
        look: "The door on the map, at the top.", pass: "The open door shows four long slats, then twelve short ones.", fail: "The slats stay as they were.", setup: [{ do: "sheet", type: "Wall", id: "door", position: { left: 600, top: 420, height: 380 } }],
        press: [{ label: "Four slats", actions: [slats(4)], back: { label: "Twelve slats", actions: [slats(12)] } }]
      }
    ]
  };

  return guided.api.build({
    test, scenes: [types, sight, reveal, light, through, near, locked, events, ceiling, windowScene],
    report: { modules: ["slow-doors", "wall-profile", "penumbra", "lib-wrapper"], settings: ["globalDisable", "allDoors", "quality", "liveWallConfig"].map(key => `slow-doors.${key}`) }
  });
})();
