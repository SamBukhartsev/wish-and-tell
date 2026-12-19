// Tiny navigation helpers shared by screens (kept separate to avoid import cycles).
let renderFn = null;
export const setRender = (f) => { renderFn = f; };
export const go = (hash) => { if (location.hash === hash) renderFn?.(); else location.hash = hash; };
export const rerender = () => renderFn?.();
