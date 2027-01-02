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
  const base = [{ do: "setting", key: "slow-doors.globalDisable", value: false }, { do: "setting", key: "slow-doors.allDoors", value: true }];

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
        title: "Every door shut", conditions: "The scene holds one door of each of the thirteen types. Every door is shut.", you: "Wait two seconds for the doors to stop. Open every door and Shut every door show each one move.",
        expect: "Each of the thirteen doorways shows a door picture that spans it, under the door's name.",
        pass: "All thirteen doorways are filled. The revolving door is a round drum and the airlock a curved shell.",
        fail: "A doorway is empty, or shows a door part-way open.", setup: [AT_TYPES], hold: 4, press: [OPEN_EVERY]
      },
      {
        title: "Every door opens", conditions: "Every door is shut.", you: "Press Open every door and watch for a second and a half.",
        expect: "Each door moves from shut to open over about a second and a half, in its own way.",
        pass: "All thirteen doors move. The revolving door turns to the next wing.",
        fail: "A door jumps to its end, stays shut, or shows two pictures at once.", setup: [AT_TYPES], hold: 4, press: [OPEN_EVERY]
      },
      {
        title: "Every door shuts again", conditions: "Every door is open.", you: "Wait two seconds for the doors to stop. Press Shut every door.",
        expect: "Each of the thirteen doorways shows its shut door again once the doors stop.",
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
        title: "A shut door hides the room", conditions: "A wall with a swing door cuts the room in two. The door is shut. You see through the Player POV token, south of the wall.", you: "Look while the door is shut. Open the door shows what it hides, and Shut the door hides it again.",
        expect: "The half of the room north of the wall is black while the door is shut.", pass: "No floor shows north of the shut door, and tokens A and B are hidden.", fail: "Any floor or token shows north of the shut door.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The view opens with the door", conditions: "The door is shut. You see through the Player POV token, south of the wall.", you: "Press Open the door and watch it for three seconds.",
        expect: "The view north of the doorway starts as a narrow strip at the right and widens as the leaf turns.", pass: "The strip widens with the leaf until the door stands open.", fail: "The whole view opens at once, or shows through the moving leaf.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The view closes with the door", conditions: "The door is open. You see through the Player POV token, south of the wall.", you: "Wait until the door stands open, three seconds. Press Shut the door and watch it.",
        expect: "The view north of the doorway narrows as the door shuts, and goes black as the door meets its frame.", pass: "The view narrows with the leaf and is gone once the door is shut.", fail: "The view goes black while the door still stands open, or stays after it is shut.", setup: [AT_ROOM, state("door", OPEN)], hold: 5, press: shuts("door")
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
        title: "A garage door uncovers the room from the doorway out", conditions: "The garage door is shut. The Player POV token stands south of it.", you: "Press Open the door and watch it for three seconds.",
        expect: "The seen floor north of the garage door starts at the doorway and grows north as the door rises.", pass: "The far edge of the seen floor moves north with the door.", fail: "The whole view north opens at once, or grows from side to side as a swinging door's does.", setup: [see(4, 8.5), pan(3, 6)], hold: 5, press: opens("garage")
      },
      {
        title: "An iris opens a round view", conditions: "The iris is shut. The Player POV token stands south of it.", you: "Press Open the door and watch the iris for three seconds.",
        expect: "The seen floor north of the iris ends in a curve at first, and grows from the middle of the doorway as the iris opens.", pass: "The edge is curved at first, and the whole view is open at the end.", fail: "The view has no curved edge, or opens at once.", setup: [see(10.5, 8.5), pan(9.5, 6)], hold: 5, press: opens("iris")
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
        title: "A shut door stops the light", conditions: "A wall with a swing door cuts a dark room in two, with a lamp north of the wall. The door is shut. You see through the Player POV token, south of the wall, which has no darkvision.", you: "Look while the door is shut. Open the door lets the light in, and Shut the door stops it again.",
        expect: "The floor south of the wall is black while the door is shut.", pass: "No light shows south of the shut door.", fail: "Light shows south of the shut door.", setup: [AT_ROOM], hold: 5, press: opens("door")
      },
      {
        title: "The light comes in with the door", conditions: "The door is shut. The lamp is north of the wall and the Player POV token south of it.", you: "Press Open the door and watch it for three seconds.",
        expect: "The lit floor south of the doorway starts narrow and widens as the leaf turns.", pass: "The light widens with the leaf until the door stands open.", fail: "The full light falls at once, or shines through the leaf.", setup: [AT_ROOM], hold: 5, press: opens("door")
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
    steps: [["Curtains part round a token", 2, "The curtains bulge round the walker and hang still again after it.", "The fabric moves aside for the walker and comes back.", "The fabric stays still, or stays pushed aside."],
      ["A swing door is pushed and swings back", 6, "The swing door swings north ahead of the walker, swings back past shut and settles.", "The door moves with the walker and ends shut.", "The door stays still, or stays open."],
      ["A revolving door turns one wing", 10, "The wings inside the drum turn once as the walker goes through, then stop.", "The wings move on by one and stand still.", "The wings stay still, or the walker stops at the drum."]
    ].map(([title, x, expect, pass, fail]) => ({
      title, conditions: "The door is shut. The walker stands south of its doorway.", you: "Press Walk north and watch.", expect, pass: `${pass} The line under the row of buttons says row 2.`, fail,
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
      title: "It opens as the walker comes and shuts as it leaves", conditions: "The sci-fi door is shut and opens when a token is within 10 ft. The walker stands 20 ft south of it.", you: "Press Walk up to the door. Once it is open, press Walk away.",
      expect: "The door opens after the walker comes up to it, and shuts after the walker leaves.", pass: "Under the row of buttons, Walk up to the door says the door is open, and Walk away says it is shut.", fail: "Walk up to the door says shut, or Walk away says open.", setup: [],
      run: [["Walk up to the door", 6, 1], ["Walk away", 9, 0]].map(([text, y, ds]) => walk(text, 6.5, y, `for (let waited = 0; by("Wall", "scifi").ds !== ${ds} && waited < 2500; waited += 50) await pause(50); return "The door is " + states[by("Wall", "scifi").ds] + ".";`))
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
        title: "A locked door rattles", conditions: "The door is shut and locked.", you: "Wait until the door stands still, then press Rattle the door.",
        expect: "The door shakes four times in its frame and stays shut.", pass: "The shakes are easy to see, and the doorway stays filled.", fail: "The door stays still, or opens.", setup: [state("door", LOCKED)], hold: 5,
        run: [{ label: "Rattle the door", js: `${FIND} return game.modules.get("slow-doors").api.rattle(by("Wall", "door").id);` }]
      },
      {
        title: "A moving door ignores clicks", conditions: "The left-hand door is shut, and its Lock while moving is on.", you: "Press Open the door, then click the door's icon within two seconds, while the door moves.",
        expect: "The door's icon is dark while the door moves, and the door goes on opening after the click.", pass: "The icon darkens, and the door ends open.", fail: "The icon stays bright, or the click turns the door back.", setup: [], hold: 5, press: opens("door")
      },
      {
        title: "A destroyed door lets a token through", conditions: "The right-hand door is shut, with Destroyed ticked. The walker stands south of its doorway.", you: "Press Walk north.",
        expect: "The right-hand doorway is empty, and the walker goes through it.", pass: "The doorway has no picture, and the line under the row of buttons says row 2.", fail: "The door's picture shows, or the line says a row above 4.", setup: [], hold: 4,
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
      title: "A blast door tells macros what happens, in order", conditions: "The blast door is shut. It takes a second and a half to open.", you: "Press Open the door and wait three seconds.",
      expect: "Three lines show under the row of buttons, in this order: opening, blast, opened.", pass: "Opening is near 0 ms, blast before 1500 ms and opened near 1500 ms.", fail: "A line is missing, repeated or out of order.", setup: [],
      run: [{ label: "Open the door", js: `${FIND} const door = by("Wall", "door"), seen = [];
        while (door.ds !== 0) { await door.update({ ds: 0 }); await pause(2000); }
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
    baseline: [...base, flag("door", { ceilingHolds: false }), { do: "update", type: "Token", id: "walker", changes: { elevation: 0 } }, put(6.5, 4.5), { do: "gm" }, flag("door", { ceilingHolds: true }), AT_ROOM],
    steps: [
      {
        title: "The roof stops a rising token", conditions: "The walker stands at 0 ft inside a revolving door. The door's roof is at 10 ft and holds tokens.", you: "Press Fly up to 30 ft.",
        expect: "The line under the row of buttons gives an elevation above 0 and below 10 ft.", pass: "The elevation is between 0 and 10 ft, and a warning says a ceiling stopped the walker.", fail: "The line says 30 ft or 0 ft.", setup: [], run: [{ label: "Fly up to 30 ft", js: fly(30) }]
      },
      {
        title: "With Ceiling Holds Tokens off it rises through", conditions: "The walker stands at 0 ft inside the revolving door. The door's Ceiling Holds Tokens is off.", you: "Press Fly up to 30 ft.",
        expect: "The line under the row of buttons says the walker is at 30 ft.", pass: "The line says 30 ft.", fail: "The line says any other height.", setup: [flag("door", { ceilingHolds: false })], run: [{ label: "Fly up to 30 ft", js: fly(30) }]
      }
    ]
  };

  const slats = n => ({ do: "field", name: "flags.slow-doors.bars", value: n });
  const windowScene = {
    key: "window", title: "The wall window", data: room(14, 11),
    make: async scene => { await scene.createEmbeddedDocuments("Wall", [door("door", "louvres", [6, 3, 9, 3], { image: "louvres-wood", duration: 250 })]); },
    baseline: [...base, flag("door", { bars: 0 }), state("door", OPEN), pan(7.2, 5)],
    steps: [
      {
        title: "Slow Doors sits under Door Animation", conditions: "The door's wall window is open.", you: "Scroll the window down.",
        expect: "Slow Doors is the first section under Door Animation in the wall window.", pass: "Slow Doors comes straight after Door Animation. Name, Wall Coordinates and Levels stay at the top.", fail: "The Slow Doors section is missing or sits elsewhere.", setup: [{ do: "sheet", type: "Wall", id: "door" }],
        press: [{ label: "Close the window", actions: [{ do: "close" }], back: { label: "Open the window", actions: [{ do: "sheet", type: "Wall", id: "door" }] } }]
      },
      {
        title: "A change shows on the door at once", conditions: "The louvre door is open, and so is its wall window.", you: "Press Four slats, then Twelve slats. Leave Update Wall alone.",
        expect: "The open door at the top of the map shows four long slats, then twelve short ones.", pass: "The slats change at each press.", fail: "The slats stay as they were.", setup: [{ do: "sheet", type: "Wall", id: "door", position: { left: Math.round(globalThis.innerWidth / 2) + 240, top: 40 } }],
        press: [{ label: "Four slats", actions: [slats(4)], back: { label: "Twelve slats", actions: [slats(12)] } }]
      }
    ]
  };

  return guided.api.build({
    test, scenes: [types, sight, reveal, light, through, near, locked, events, ceiling, windowScene],
    report: { modules: ["slow-doors", "wall-profile", "penumbra", "lib-wrapper"], settings: ["globalDisable", "allDoors", "quality"].map(key => `slow-doors.${key}`) }
  });
})();
