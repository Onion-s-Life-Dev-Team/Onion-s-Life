// Mobile touch controls for the game scene: a docked joystick (bottom-left),
// a single jump button (bottom-right), and a utility row top-right
// (DJ / restart / home).
//
// Input model: DOM-level touch listeners on the game canvas with per-finger
// `identifier` tracking. kaplay's built-in onTouchStart/onTouchEnd are a
// single stream (one global "pressed button" state), which is why the old
// controls could not move and jump at the same time. Raw DOM listeners let
// each finger act independently: hold the joystick, tap jump with another.
//
// Lifecycle: kaplay-managed events (onUpdate) and objects die with the
// scene, but DOM listeners on the canvas are NOT kaplay-managed — the canvas
// outlives scenes. `cleanup` removes them and is called from:
//   - the restart/home buttons, before navigating away;
//   - the returned destroy() (the r-key path in game-main.js);
//   - defensively at the top of the next registration (module-level
//     activeCleanup), so no navigation path can leak or stack listeners.

// Handle to the live instance's cleanup, so re-entering the game scene
// always removes the previous instance's canvas listeners first.
let activeCleanup = null;

export default function registerTouchControls({
  onion,
  moveOnion,
  performJump,
  levelId,
  setHighLevel,
  rEnabled,
  music,
  applyRandomEffects,
  continuouslyChangeEffects,
  isPlayerDead,
}) {
  if (!isTouchscreen()) return null;

  // Defensive: drop a previous scene instance's listeners whatever path
  // brought us here (level progression, cheat skip, debug re-entry, ...).
  if (activeCleanup) activeCleanup();

  const canvas = document.querySelector("canvas");

  // Map DOM (CSS px) coords to kaplay coords. The canvas is sized 1:1 with
  // the viewport, but scale through the bounding rect so CSS transforms or
  // resizes can't desync input from rendering.
  const toGameCoords = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    return vec2(
      (clientX - r.left) * (canvas.width / r.width),
      (clientY - r.top) * (canvas.height / r.height),
    );
  };

  // --- Layout (defaults; tune by feel) ---
  const STICK_CENTER = vec2(width() * 0.16, height() * 0.72);
  const STICK_RADIUS = 90;
  const GRAB_RADIUS = STICK_RADIUS * 1.3;
  const KNOB_RADIUS = 36;
  const DEAD_ZONE = 0.25; // fraction of STICK_RADIUS
  const MAX_MOVE = 400; // matches the old held-arrow speed

  // --- Touch UI: no area() components — manual hit-testing keeps the touch
  // UI out of physics entirely. All tagged "touchUI" (tests probe this). ---
  add([
    circle(STICK_RADIUS),
    color(0, 0, 0),
    opacity(0.25),
    fixed(),
    pos(STICK_CENTER.x, STICK_CENTER.y),
    anchor("center"),
    "touchUI",
  ]);
  const stickKnob = add([
    circle(KNOB_RADIUS),
    color(255, 255, 255),
    opacity(0.7),
    fixed(),
    pos(STICK_CENTER.x, STICK_CENTER.y),
    anchor("center"),
    "touchUI",
  ]);
  const jump = add([
    sprite("jumpbutton"),
    fixed(),
    pos(width() * 0.8, height() * 0.8),
    scale(2),
    "touchUI",
  ]);
  const restart = add([
    sprite("restart"),
    fixed(),
    pos(width() * 0.8, height() * 0.15),
    scale(2),
    "touchUI",
  ]);
  const home = add([
    sprite("home"),
    fixed(),
    pos(width() * 0.9, height() * 0.15),
    scale(2),
    "touchUI",
  ]);
  const dj = add([
    sprite("dj"),
    fixed(),
    pos(width() * 0.7, height() * 0.15),
    scale(2),
    "touchUI",
  ]);
  const djHome = { x: dj.pos.x, y: dj.pos.y };

  // Sprites are top-left anchored: the drawn box is pos..pos+size*scale.
  const hitRect = (obj, p) =>
    p.x >= obj.pos.x &&
    p.x <= obj.pos.x + obj.width * obj.scale.x &&
    p.y >= obj.pos.y &&
    p.y <= obj.pos.y + obj.height * obj.scale.y;

  // --- Input state ---
  // stick.dir: -1 left / 0 none / 1 right; stick.strength: 0..1 (proportional)
  const stick = { id: null, dir: 0, strength: 0 };
  // identifier -> button name, for per-finger press visuals on touch end
  const pressedButtons = new Map();

  const updateStick = (p) => {
    // Plain arithmetic (no vec2 instance methods): clamp the offset to the
    // base circle, move the knob, map the horizontal axis past the dead zone.
    let ox = p.x - STICK_CENTER.x;
    let oy = p.y - STICK_CENTER.y;
    const len = Math.hypot(ox, oy);
    if (len > STICK_RADIUS) {
      ox = (ox / len) * STICK_RADIUS;
      oy = (oy / len) * STICK_RADIUS;
    }
    // Whole-vec2 assignment: obj.pos.x writes silently fail in alpha.25+.
    stickKnob.pos = vec2(STICK_CENTER.x + ox, STICK_CENTER.y + oy);
    const horizontal = ox / STICK_RADIUS; // -1..1
    const mag = Math.abs(horizontal);
    if (mag <= DEAD_ZONE) {
      stick.dir = 0;
      stick.strength = 0;
    } else {
      stick.dir = horizontal < 0 ? -1 : 1;
      stick.strength = (mag - DEAD_ZONE) / (1 - DEAD_ZONE);
    }
  };

  const resetStick = () => {
    stick.id = null;
    stick.dir = 0;
    stick.strength = 0;
    stickKnob.pos = vec2(STICK_CENTER.x, STICK_CENTER.y);
  };

  // --- DJ button animation state (single persistent onUpdate, no per-press
  // registrations — the old code leaked one onUpdate handler per press) ---
  let djAnimating = false;
  let djStart = 0;

  onUpdate(() => {
    if (isPlayerDead() || !onion.exists()) {
      resetStick();
      return;
    }
    if (stick.id !== null && stick.strength > 0) {
      // moveOnion(invert, distance): invert=true moves left
      moveOnion(stick.dir < 0, MAX_MOVE * stick.strength);
    }
    if (djAnimating) {
      const elapsed = time() - djStart;
      if (elapsed >= 1) {
        djAnimating = false;
        dj.angle = 0;
        dj.scale = vec2(2);
        dj.pos = vec2(djHome.x, djHome.y);
      } else {
        dj.angle = elapsed * 360;
        dj.scale = vec2(1 + Math.sin(time() * 4) * 0.2);
        dj.pos = vec2(djHome.x + Math.sin(time() * 4) * 4, djHome.y);
      }
    }
  });

  // --- Cleanup: removes the DOM listeners. Idempotent, so the r-key path's
  // explicit destroy() and the defensive call at next registration can both
  // run safely. kaplay objects/onUpdate need no cleanup here (scene-scoped). ---
  const cleanup = () => {
    canvas.removeEventListener("touchstart", onTouchStart);
    canvas.removeEventListener("touchmove", onTouchMove);
    canvas.removeEventListener("touchend", onTouchEnd);
    canvas.removeEventListener("touchcancel", onTouchEnd);
    if (activeCleanup === cleanup) activeCleanup = null;
  };
  activeCleanup = cleanup;

  // --- DOM touch handlers ---
  function onTouchStart(e) {
    for (const t of e.changedTouches) {
      const p = toGameCoords(t.clientX, t.clientY);

      // (a) joystick grab — generous radius, first finger wins
      if (
        stick.id === null &&
        Math.hypot(p.x - STICK_CENTER.x, p.y - STICK_CENTER.y) <= GRAB_RADIUS
      ) {
        stick.id = t.identifier;
        updateStick(p);
        e.preventDefault();
        continue;
      }
      // (b) jump — routes through the shared keyboard handler
      if (hitRect(jump, p)) {
        pressedButtons.set(t.identifier, "jump");
        jump.scale = vec2(1.8);
        performJump();
        e.preventDefault();
        continue;
      }
      // (c) dj — same music effects as before, spin via the persistent onUpdate
      if (hitRect(dj, p)) {
        pressedButtons.set(t.identifier, "dj");
        if (!djAnimating) {
          djAnimating = true;
          djStart = time();
        }
        if (music && music.paused) {
          applyRandomEffects();
        } else {
          applyRandomEffects();
          continuouslyChangeEffects();
        }
        e.preventDefault();
        continue;
      }
      // (d) restart — clean up listeners before navigating
      if (rEnabled && hitRect(restart, p)) {
        pressedButtons.set(t.identifier, "restart");
        cleanup();
        music.stop();
        go("game", { levelId: levelId });
        e.preventDefault();
        continue;
      }
      // (e) home — clean up listeners before navigating
      if (hitRect(home, p)) {
        pressedButtons.set(t.identifier, "home");
        cleanup();
        music.stop();
        setHighLevel(levelId);
        go("title");
        e.preventDefault();
        continue;
      }
    }
  }

  function onTouchMove(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        updateStick(toGameCoords(t.clientX, t.clientY));
        e.preventDefault();
      }
    }
  }

  function onTouchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        resetStick();
      }
      // Only the jump button has a press visual; dj's scale is owned by the
      // animation (which always resets it), restart/home navigate away.
      if (pressedButtons.get(t.identifier) === "jump") {
        jump.scale = vec2(2);
      }
      pressedButtons.delete(t.identifier);
    }
  }

  canvas.addEventListener("touchstart", onTouchStart, { passive: false });
  canvas.addEventListener("touchmove", onTouchMove, { passive: false });
  canvas.addEventListener("touchend", onTouchEnd);
  canvas.addEventListener("touchcancel", onTouchEnd);

  return { destroy: cleanup };
}