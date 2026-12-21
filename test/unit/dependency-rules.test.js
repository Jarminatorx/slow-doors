import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { findBreaches, growth, readSources } from '../../tools/dependency-rules.mjs';

const recorded = JSON.parse(readFileSync(new URL('./dependency-breaches.json', import.meta.url), 'utf8'));

describe('the runtime files and the dependency rules of docs/architecture.md', () => {
  // When a unit removes breaches, record the shorter list: node tools/dependency-rules.mjs > test/unit/dependency-breaches.json
  it('has no breach beyond the recorded list', () => {
    expect(growth(findBreaches(readSources()), recorded)).toEqual([]);
  });

  it('reads the entry file and both large files', () => {
    expect(Object.keys(readSources())).toEqual(expect.arrayContaining(['slow-doors.js', 'wall-config.js', 'panel.js']));
  });
});

describe('the rule checker', () => {
  const clean = { layers: [], pureGlobals: [], features: [], moduleIds: {}, wraps: {}, rawFlags: {}, typeKeys: {}, panelKit: [], cycles: [] };
  const breaches = sources => findBreaches({ 'core/segment.js': '', 'host/doors.js': '', 'types/registry.js': '', ...sources });

  it('accepts imports that run downward', () => {
    expect(breaches({
      'slow-doors.js': 'import "./ui/wall-window/section.js"; import "./features/peek/index.js";',
      'ui/wall-window/section.js': 'import "../../features/peek/index.js"; import "../../node_modules/panel-kit/kit.js";',
      'features/peek/index.js': 'import "./perceptive.js"; import "../../types/registry.js"; const load = () => import("../../host/doors.js");',
      'features/peek/perceptive.js': 'export const MODULE = "perceptive";',
      'types/garage.js': 'import "../core/segment.js"; export const key = "garage";',
      'host/heights.js': 'import "../core/segment.js"; game.modules.get("wall-profile");',
      'host/wrap.js': 'libWrapper.register();',
      'host/flags.js': 'export const read = (doc, key) => doc.flags[MODULE_ID]?.[key];'
    })).toEqual(clean);
  });

  it('follows an import from under scripts/ to a file still at the root', () => {
    expect(breaches({ 'host/edges.js': 'import "../../compat/wall-profile.js";', 'compat/wall-profile.js': '' })).toEqual(clean);
  });

  it('rule 1: an import from a higher layer', () => {
    expect(breaches({ 'host/edges.js': 'import "../types/registry.js";' }).layers).toEqual(['host/edges.js -> types/registry.js (host -> types)']);
  });

  it('rule 2: a host global in core/ or types/, and none where a local binding carries the name', () => {
    expect(breaches({
      'core/leaves.js': 'export const cut = (canvas, n) => canvas.width + Math.max(n, PIXI.VERSION) + game.x; setTimeout(cut, 1);',
      'types/iris.js': 'export const shape = () => CONFIG.Wall;'
    }).pureGlobals).toEqual(['core/leaves.js uses PIXI', 'core/leaves.js uses game', 'types/iris.js uses CONFIG']);
  });

  it('rule 3: one feature imports another, and a feature may import its own files', () => {
    expect(breaches({
      'features/peek/index.js': 'import "./perceptive.js"; import "../rest.js";',
      'features/peek/perceptive.js': '',
      'features/rest.js': ''
    }).features).toEqual(['features/peek/index.js -> features/rest.js']);
  });

  it("rule 4: another module's id outside its home, counted per file", () => {
    expect(breaches({
      'features/rest.js': 'game.modules.get("penumbra"); const murals = "penumbra-wall-murals";',
      'host/murals.js': 'game.modules.get("penumbra-wall-murals");'
    }).moduleIds).toEqual({ 'features/rest.js': 2 });
  });

  it('rule 5: libWrapper outside host/wrap.js', () => {
    expect(breaches({ 'features/rest.js': 'if (globalThis.libWrapper) libWrapper.register();' }).wraps).toEqual({ 'features/rest.js': 2 });
  });

  it('rule 6: every form of raw flag access, counted per file', () => {
    expect(breaches({
      'ui/wall-window/section.js': [
        'const a = doc.flags[MODULE_ID]?.speed;',
        'const b = doc?.flags?.["slow-doors"];',
        'doc.update({ flags: { [MODULE_ID]: { speed: null } } });',
        'doc.getFlag(MODULE_ID, "speed"); doc.setFlag("slow-doors", "speed", 1);',
        'const c = `flags.${MODULE_ID}.speed` + "flags.-=slow-doors";'
      ].join('\n')
    }).rawFlags).toEqual({ 'ui/wall-window/section.js': 7 });
  });

  it("rule 7: a door type's key outside types/", () => {
    expect(breaches({
      'features/rest.js': 'if (type === "garage" || type === "iris") open();',
      'types/garage.js': 'export const key = "garage";'
    }).typeKeys).toEqual({ 'features/rest.js': 2 });
  });

  it('rule 7: the names in the list of door events are no type keys', () => {
    expect(breaches({
      'core/flag-schema.js': 'export const DOOR_EVENTS = ["opening", "blast"]; export const kind = "blast";'
    }).typeKeys).toEqual({ 'core/flag-schema.js': 1 });
  });

  it('rule 8: the panel kit imported outside ui/', () => {
    expect(breaches({ 'features/rest.js': 'import "../node_modules/panel-kit/kit.js";' }).panelKit).toEqual(['features/rest.js']);
  });

  it('rule 9: a cycle, however long', () => {
    expect(breaches({
      'host/a.js': 'import "./b.js";',
      'host/b.js': 'import "./c.js";',
      'host/c.js': 'import "./a.js"; import "./d.js";',
      'host/d.js': ''
    }).cycles).toEqual(['host/a.js <-> host/b.js <-> host/c.js']);
  });

  it('treats a file that still sits outside the layers as its planned home', () => {
    expect(breaches({
      'compat/lib-wrapper.js': 'libWrapper.register();',
      'compat/perceptive.js': 'export const MODULE = "perceptive";',
      'wall-config.js': 'import "./panel.js";',
      'panel.js': 'import "./node_modules/panel-kit/kit.js";'
    })).toEqual(clean);
  });

  it('refuses a file with no layer', () => {
    expect(() => breaches({ 'helpers.js': '' })).toThrow(/has no layer/);
  });

  it('reports only what grew past the recorded list', () => {
    const found = { ...clean, layers: ['a -> b (host -> ui)'], rawFlags: { 'x.js': 3, 'y.js': 1 } };
    expect(growth(found, { layers: ['a -> b (host -> ui)'], rawFlags: { 'x.js': 2, 'y.js': 1 } })).toEqual([
      expect.stringContaining('x.js has 3 sites, 2 recorded')
    ]);
  });
});
