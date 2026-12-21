/** A `canvasReady` reaction that puts `fn` on the ticker at the first scene. The ticker outlives the scene and keeps it. */
export function onFirstScene(fn) {
  let ticking = false;
  return () => {
    if (ticking) return;
    ticking = true;
    canvas.app.ticker.add(fn);
  };
}
