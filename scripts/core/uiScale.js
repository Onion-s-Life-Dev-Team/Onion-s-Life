// Shared UI scale factor: the game's menus were designed for a ~720px-tall
// viewport; scale UI proportionally on any screen, capped for 4K sanity.
export function uiScale() {
  return Math.min(height() / 720, 1.5);
}