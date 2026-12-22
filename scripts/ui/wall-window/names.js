import { doorDisplayName } from "../../doors/door-names.js";

export function showNameInTitle(app, root) {
  const name = doorDisplayName(app.document);
  const el = root.querySelector?.(".window-header .window-title");
  if (!el) return;
  const base = (typeof app.title === "string" && app.title) || el.dataset.sdBaseTitle || el.textContent;
  el.dataset.sdBaseTitle = base;
  const id = app.document?.id;
  const text = !name ? base : (id && base.includes(id) ? base.replace(id, name) : `${base}: ${name}`);
  if (el.textContent !== text) el.textContent = text;
}

// A fallback for features/walls-tab.js, for a Walls tab whose labels are drawn another way.
export function namesInWallTab(root) {
  const walls = globalThis.canvas?.scene?.walls;
  if (!root?.querySelectorAll || !walls) return;
  for (const entry of root.querySelectorAll("[data-entry-id], [data-document-id]")) {
    const id = entry.dataset.entryId ?? entry.dataset.documentId;
    const name = doorDisplayName(walls.get?.(id));
    if (!name) continue;
    const walker = document.createTreeWalker(entry, 4 /* NodeFilter.SHOW_TEXT */);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue.includes(id)) node.nodeValue = node.nodeValue.replace(id, name);
    }
    if (entry.title?.includes?.(id)) entry.title = entry.title.replace(id, name);
  }
}

export function refreshWallTabs() {
  for (const app of foundry.applications?.instances?.values?.() ?? []) {
    if (app?.constructor?.name === "WallTab" && app.rendered) app.render();
  }
}
