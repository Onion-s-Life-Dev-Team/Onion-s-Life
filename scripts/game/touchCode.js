import { uiScale } from "../core/uiScale.js";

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
  // UI scales with the viewport (menus designed for a ~720px-tall screen;
  // see scripts/core/uiScale.js). MAX_MOVE is world-space gameplay speed
  // and deliberately does NOT scale.
  const s = uiScale();
  // Dynamic joystick: no fixed position — a press anywhere left of
  // STICK_ZONE_X spawns the stick under the finger. Every button lives on
  // the right half, so the zones can't conflict.
  const STICK_ZONE_X = width() * 0.5;
  const STICK_RADIUS = 120 * s;
  const KNOB_RADIUS = 60 * s;
  const DEAD_ZONE = 0.25; // fraction of STICK_RADIUS
  const MAX_MOVE = 400; // world units — gameplay speed, unscaled

  // --- Touch UI: no area() components — manual hit-testing keeps the touch
  // UI out of physics entirely. All tagged "touchUI" (tests probe this). ---
  const stickBase = add([
    circle(STICK_RADIUS),
    color(0, 0, 0),
    opacity(0.25),
    fixed(),
    pos(0, 0),
    anchor("center"),
    "touchUI",
  ]);
  const stickKnob = add([
    circle(KNOB_RADIUS),
    color(255, 255, 255),
    opacity(0.7),
    fixed(),
    pos(0, 0),
    anchor("center"),
    "touchUI",
  ]);
  // Hidden until a press spawns them, parked at (0,0) until then — pos(0,0)
  // attaches the pos component (without it, obj.pos writes do nothing) and
  // the grab handler repositions both to the touch point. There is no
  // hidden() component in alpha.27 — obj.hidden is a plain flag the renderer
  // checks (same pattern as performanceDirector.js).
  stickBase.hidden = true;
  stickKnob.hidden = true;
  const jump = add([
    sprite("jumpbutton"),
    fixed(),
    pos(width() * 0.8, height() * 0.8),
    scale(3 * s),
    "touchUI",
  ]);
  const restart = add([
    sprite("restart"),
    fixed(),
    pos(width() * 0.8, height() * 0.15),
    scale(3 * s),
    "touchUI",
  ]);
  const home = add([
    sprite("home"),
    fixed(),
    pos(width() * 0.9, height() * 0.15),
    scale(3 * s),
    "touchUI",
  ]);
  const dj = add([
    sprite("dj"),
    fixed(),
    pos(width() * 0.7, height() * 0.15),
    scale(3 * s),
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
  // stick.cx/cy: where the current grab spawned the stick (touch-down point).
  const stick = { id: null, dir: 0, strength: 0, cx: 0, cy: 0 };
  // identifier -> button name, for per-finger press visuals on touch end
  const pressedButtons = new Map();

  const updateStick = (p) => {
    // Plain arithmetic (no vec2 instance methods): clamp the offset to the
    // base circle, move the knob, map the horizontal axis past the dead zone.
    let ox = p.x - stick.cx;
    let oy = p.y - stick.cy;
    const len = Math.hypot(ox, oy);
    if (len > STICK_RADIUS) {
      ox = (ox / len) * STICK_RADIUS;
      oy = (oy / len) * STICK_RADIUS;
    }
    // Whole-vec2 assignment: obj.pos.x writes silently fail in alpha.25+.
    stickKnob.pos = vec2(stick.cx + ox, stick.cy + oy);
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
    stickBase.hidden = true;
    stickKnob.hidden = true;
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
    // Visibility is a pure function of the grab: the performance director's
    // quality sweeps cull every object with a pos by world-camera distance,
    // which could otherwise reveal the idle stick at (0,0) or hide a grabbed
    // one mid-drag. Re-assert every frame.
    stickBase.hidden = stick.id === null;
    stickKnob.hidden = stick.id === null;
    if (stick.id !== null && stick.strength > 0) {
      // moveOnion(invert, distance): invert=true moves left
      moveOnion(stick.dir < 0, MAX_MOVE * stick.strength);
    }
    if (djAnimating) {
      const elapsed = time() - djStart;
      if (elapsed >= 1) {
        djAnimating = false;
        dj.angle = 0;
        dj.scale = vec2(2 * s);
        dj.pos = vec2(djHome.x, djHome.y);
      } else {
        dj.angle = elapsed * 360;
        dj.scale = vec2((1 + Math.sin(time() * 4) * 0.2) * s);
        dj.pos = vec2(djHome.x + Math.sin(time() * 4) * 4 * s, djHome.y);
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

      // (a) dynamic joystick — any press in the left half spawns the stick
      // under the finger; first finger wins
      if (stick.id === null && p.x <= STICK_ZONE_X) {
        stick.id = t.identifier;
        stick.cx = p.x;
        stick.cy = p.y;
        // Whole-vec2 assignment: obj.pos.x writes silently fail in alpha.25+.
        stickBase.pos = vec2(p.x, p.y);
        stickBase.hidden = false;
        stickKnob.hidden = false;
        updateStick(p);
        e.preventDefault();
        continue;
      }
      // (b) jump — routes through the shared keyboard handler
      if (hitRect(jump, p)) {
        pressedButtons.set(t.identifier, "jump");
        jump.scale = vec2(1.8 * s);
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
        jump.scale = vec2(2 * s);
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