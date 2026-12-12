/* MemoryLeak Games input helper, version 3 (Dec 10, 2026).
 * v2: a key pressed and released between two update() calls still counts as pressed for one frame.
 * v3: p can also be a source ("kb", "pad:0"), to read one device whatever slot it is in;
 *     menu focus prefers the button that lines up with the current one (wide buttons were skipped).
 * Master copy: site/brand/input.js. Each game keeps its own copy and loads it locally;
 * never load this from /brand/ at run time. Classic script, no dependencies.
 * Test page: https://memoryleakgames.com/brand/controllers.html
 *
 * var input = ML.input.create({
 *   actions: {                      // merged over the standard actions below; null drops one
 *     fire: { keys: ["Space"], pad: [0], label: "Throw", touch: "Tap Fire" },
 *   },
 *   players: 1,                     // 2+ = slots that devices join (see join/assign)
 *   onPause: function () {},        // tab hidden, window blurred or a player's controller unplugged
 *   onPauseKey: function () {},     // Esc or P (keyboard) or Start (controller): open or close the pause menu.
 *                                   // While a menu is open, Esc is Back instead and only P/Start call this.
 *   onMenuBack: function () {},     // Back pressed in a menu with no visible [data-ml-back] button
 * });
 *
 * Each game frame:   input.update()  then
 *   input.down("fire", p)     held now          input.pressed("fire", p)   went down this frame
 *   input.released("fire", p) went up           input.move(p) / input.aim(p)  -> {x, y}, -1..1
 *   (p = player slot, or a source such as "pad:0"; leave it out to accept any device)
 * Menus:   input.menu(el) while a menu is open, input.menu(null) during play. The D-pad, stick and arrow
 *          keys move focus between buttons; the confirm button presses it; Back presses [data-ml-back].
 * Players: input.join(slot, cb) waits for a confirm press from a free device; input.assign(slot, source);
 *          input.source(slot); input.sources() -> ["kb", "pad:0", ...]
 * Labels:  input.label("fire", p) -> "A" / "Cross" / "B" (Nintendo) / "Space"; input.family(p);
 *          input.device(p) -> "keyboard" | "pad" | "touch" | "mouse"; input.controlsTable() -> <table>
 * Other:   input.rumble(p, ms, strength), input.destroy()
 *
 * Shared settings (all games, localStorage "ml.settings"): ML.input.settings.get(), .set(patch),
 *   .onChange(fn), .reducedMotion(); ML.input.settingsPanel({ rows }) -> <div> of controls.
 *   Text size sets --ml-text-scale on <html> (1, 1.25, 1.6) and class ml-text-large / ml-tv.
 *   TV size also sets --ml-safe (5% margin). ML.input.tvHint() -> true once when a controller is
 *   used on a big screen with no touch and the player hasn't picked a text size.
 *
 * Controller buttons by position (browser "standard" layout): 0 bottom, 1 right, 2 left, 3 top,
 * 4/5 bumpers, 6/7 triggers, 8 select/view, 9 start/menu, 10/11 stick clicks, 12-15 D-pad up/down/left/right.
 * A Nintendo controller's A is on the right, so it is Back unless the "Swap confirm and back" setting is on.
 */
(function () {
  "use strict";
  var ML = (window.ML = window.ML || {});
  if (ML.input) return;
  var VERSION = 3;

  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || "null");
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { /* storage off: settings last for this visit only */ }
    return null;
  }

  // ---------- Shared settings ----------
  var SKEY = "ml.settings";
  var DEFAULTS = { sound: true, volume: 0.8, text: "normal", motion: "auto", shake: true, swap: false, rumble: true };
  var current = Object.assign({}, DEFAULTS, store(SKEY) || {});
  var listeners = [];
  var root = document.documentElement;

  function applySettings() {
    var scale = { normal: 1, large: 1.25, tv: 1.6 }[current.text] || 1;
    root.style.setProperty("--ml-text-scale", scale);
    root.style.setProperty("--ml-safe", current.text === "tv" ? "5vmin" : "0px");
    root.classList.toggle("ml-text-large", current.text === "large");
    root.classList.toggle("ml-tv", current.text === "tv");
    root.classList.toggle("ml-reduce-motion", reducedMotion());
  }
  function reducedMotion() {
    if (current.motion === "reduced") return true;
    if (current.motion === "full") return false;
    return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  var settings = {
    get: function () { return Object.assign({}, current); },
    set: function (patch) {
      Object.assign(current, patch || {});
      var saved = store(SKEY) || {};
      store(SKEY, Object.assign(saved, patch || {}));
      applySettings();
      var copy = settings.get();
      listeners.forEach(function (fn) { try { fn(copy); } catch (e) { setTimeout(function () { throw e; }); } });
    },
    onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    reducedMotion: reducedMotion,
  };
  addEventListener("storage", function (e) { // another tab or game changed them
    if (e.key !== SKEY) return;
    current = Object.assign({}, DEFAULTS, store(SKEY) || {});
    settings.set({});
  });
  applySettings();

  // ---------- Styles (games that don't load brand.css still get these) ----------
  function injectCSS() {
    if (document.getElementById("ml-input-css")) return;
    var s = document.createElement("style");
    s.id = "ml-input-css";
    s.textContent =
      "html.ml-nav :focus,:focus-visible{outline:4px solid #3DA5F4;outline-offset:3px}" +
      ".ml-controls{border-collapse:collapse;font:inherit;width:100%}" +
      ".ml-controls th,.ml-controls td{border:2px solid #000;padding:6px 10px;text-align:left;vertical-align:top}" +
      ".ml-controls th{background:#EFE7D3;font-weight:700}" +
      "@media (max-width:520px){.ml-controls .ml-other{display:none}}" +
      ".ml-controls kbd{font:700 .9em/1 inherit;display:inline-block;padding:2px 6px;margin:1px 2px;border:2px solid #000;background:#fff;color:#000}" +
      ".ml-settings{display:grid;gap:12px}" +
      ".ml-settings fieldset{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
      ".ml-settings legend{font-weight:700;padding:0;margin-bottom:6px;width:100%}" +
      ".ml-settings label{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 10px;border:2px solid #000;background:#fff;color:#000;cursor:pointer}" +
      ".ml-settings label:has(input:checked){background:#80FF84}" +
      ".ml-settings input[type=range]{min-width:160px;min-height:44px}" +
      "html.ml-tv .ml-settings label{min-height:48px}";
    (document.head || root).appendChild(s);
  }

  // ---------- Keyboard and pointer ----------
  var keys = Object.create(null);
  var taps = Object.create(null);
  var lastKind = "mouse";
  var lastPad = -1;
  var touchSeen = false;
  function setKind(kind) {
    lastKind = kind;
    root.classList.toggle("ml-nav", kind === "keyboard" || kind === "pad");
  }
  addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (!e.repeat) taps[e.code] = (taps[e.code] || 0) + 1; // counts presses, so a tap between frames isn't lost
    if (e.code !== "Tab" || !e.repeat) setKind("keyboard");
  }, true);
  addEventListener("keyup", function (e) { keys[e.code] = false; }, true);
  addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") touchSeen = true;
    setKind(e.pointerType === "touch" || e.pointerType === "pen" ? "touch" : "mouse");
  }, true);
  addEventListener("blur", function () { keys = Object.create(null); });

  // ---------- Controllers ----------
  function pads() {
    var list = [];
    try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { /* blocked by policy */ }
    var out = [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].connected) out.push(list[i]);
    return out;
  }
  function padBy(index) {
    var all = pads();
    for (var i = 0; i < all.length; i++) if (all[i].index === index) return all[i];
    return null;
  }
  function family(pad) {
    if (!pad) return "generic";
    var id = pad.id.toLowerCase();
    if (/xbox|xinput|045e/.test(id)) return "xbox";
    if (/playstation|dualsense|dualshock|054c|wireless controller/.test(id)) return "playstation";
    if (/nintendo|switch|pro controller|joy-con|057e/.test(id)) return "nintendo";
    return "generic";
  }
  var PAD_NAMES = {
    xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L stick", "R stick"],
    playstation: ["Cross", "Circle", "Square", "Triangle", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3"],
    nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "L stick", "R stick"],
  };
  PAD_NAMES.generic = PAD_NAMES.xbox;
  var DPAD = ["D-pad up", "D-pad down", "D-pad left", "D-pad right"];
  function padButtonName(fam, b) {
    if (b >= 12 && b <= 15) return DPAD[b - 12];
    return (PAD_NAMES[fam] || PAD_NAMES.generic)[b] || "Button " + b;
  }
  var DEAD = 0.35;
  function pressedButton(pad, b) {
    var btn = pad.buttons[b];
    if (!btn) return false;
    return btn.pressed || btn.value > 0.5;
  }

  // ---------- Actions ----------
  var STANDARD = {
    confirm: { keys: ["Enter", "NumpadEnter", "Space"], pad: [0] },
    back: { keys: ["Escape", "Backspace"], pad: [1] },
    pause: { keys: ["Escape", "KeyP"], pad: [9] },
    help: { keys: ["KeyH", "Slash"], pad: [8] },
    mute: { keys: ["KeyM"], pad: [] },
    up: { keys: ["ArrowUp", "KeyW"], pad: [12], axis: [1, -1] },
    down: { keys: ["ArrowDown", "KeyS"], pad: [13], axis: [1, 1] },
    left: { keys: ["ArrowLeft", "KeyA"], pad: [14], axis: [0, -1] },
    right: { keys: ["ArrowRight", "KeyD"], pad: [15], axis: [0, 1] },
    second: { keys: ["KeyX"], pad: [2] },
    prev: { keys: ["KeyQ", "PageUp"], pad: [4] },
    next: { keys: ["KeyE", "PageDown", "Tab"], pad: [5] },
    fine: { keys: ["ShiftLeft", "ShiftRight"], pad: [6] },
  };
  function swapButton(b) {
    if (!current.swap) return b;
    return b === 0 ? 1 : b === 1 ? 0 : b;
  }

  var KEY_NAMES = {
    Enter: "Enter", NumpadEnter: "Enter", Space: "Space", Escape: "Esc", Backspace: "Backspace", Tab: "Tab",
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
    ShiftLeft: "Shift", ShiftRight: "Shift", Slash: "?", PageUp: "PgUp", PageDown: "PgDn",
    Equal: "+", Minus: "−", NumpadAdd: "+", NumpadSubtract: "−",
  };
  function keyName(code) {
    if (KEY_NAMES[code]) return KEY_NAMES[code];
    var m = /^(Key|Digit|Numpad)(.+)$/.exec(code);
    return m ? m[2] : code;
  }

  var helpers = [];

  function create(opts) {
    opts = opts || {};
    injectCSS();
    var actions = {};
    var name;
    for (name in STANDARD) actions[name] = STANDARD[name];
    for (name in opts.actions || {}) {
      if (opts.actions[name] === null) delete actions[name];
      else actions[name] = Object.assign({ keys: [], pad: [] }, opts.actions[name]);
    }
    var players = Math.max(1, opts.players || 1);
    var slots = [];
    var joinWait = [];
    var prev = {}; // source -> {action: bool} at the game's last update()
    var now = {};
    var seenTaps = Object.assign({}, taps); // key press counts at this helper's last update()
    var menuRoot = null;
    var menuPrev = {};
    var repeatAt = {};
    var alive = true;
    var tvAsked = false;

    function sources() {
      var out = ["kb"];
      pads().forEach(function (p) { out.push("pad:" + p.index); });
      return out;
    }
    function readSource(src, act) {
      var a = actions[act];
      if (!a) return false;
      if (src === "kb") {
        for (var i = 0; i < a.keys.length; i++) {
          var c = a.keys[i];
          if (keys[c] || (taps[c] || 0) !== (seenTaps[c] || 0)) return true;
        }
        return false;
      }
      var pad = padBy(+src.slice(4));
      if (!pad) return false;
      for (var j = 0; j < (a.pad || []).length; j++) if (pressedButton(pad, swapButton(a.pad[j]))) return true;
      if (a.axis) {
        var v = pad.axes[a.axis[0]] || 0;
        if (v * a.axis[1] > DEAD) return true;
      }
      return false;
    }
    function snapshot() {
      var snap = {};
      sources().forEach(function (src) {
        var s = (snap[src] = {});
        for (var act in actions) s[act] = readSource(src, act);
      });
      return snap;
    }
    function srcsFor(p) {
      if (typeof p === "string") return [p]; // one device
      if (p === undefined || players === 1) return null; // any device
      return slots[p] ? [slots[p]] : [];
    }
    function test(state, act, p) {
      var list = srcsFor(p);
      for (var src in state) {
        if (list && list.indexOf(src) < 0) continue;
        if (state[src][act]) return true;
      }
      return false;
    }
    function edge(act, p, wantDown) {
      var list = srcsFor(p);
      for (var src in now) {
        if (list && list.indexOf(src) < 0) continue;
        var was = !!(prev[src] && prev[src][act]);
        var is = !!now[src][act];
        if (wantDown ? is && !was : was && !is) return true;
      }
      return false;
    }
    function stickOf(p, axX, axY, padMove) {
      var x = 0, y = 0;
      var list = srcsFor(p) || sources();
      list.forEach(function (src) {
        if (src === "kb") {
          if (padMove) {
            x += (keysFor("right") ? 1 : 0) - (keysFor("left") ? 1 : 0);
            y += (keysFor("down") ? 1 : 0) - (keysFor("up") ? 1 : 0);
          }
          return;
        }
        var pad = padBy(+src.slice(4));
        if (!pad) return;
        var ax = pad.axes[axX] || 0, ay = pad.axes[axY] || 0;
        if (Math.hypot(ax, ay) > DEAD * 0.6) { x += ax; y += ay; }
        if (padMove) {
          x += (pressedButton(pad, 15) ? 1 : 0) - (pressedButton(pad, 14) ? 1 : 0);
          y += (pressedButton(pad, 13) ? 1 : 0) - (pressedButton(pad, 12) ? 1 : 0);
        }
      });
      var len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return { x: x, y: y };
    }
    function srcOf(p) { // the device behind p, for labels and rumble
      if (typeof p === "string") return p;
      if (p === undefined || players === 1) return lastPad >= 0 ? "pad:" + lastPad : null;
      return slots[p] || null;
    }
    function keysFor(act) {
      var a = actions[act];
      if (!a) return false;
      for (var i = 0; i < a.keys.length; i++) if (keys[a.keys[i]]) return true;
      return false;
    }

    // ----- Menus: spatial focus navigation -----
    var FOCUSABLE = "button,[href],input,select,textarea,[tabindex]:not([tabindex='-1'])";
    function visible(el) {
      if (el.disabled || el.closest("[hidden],[inert]")) return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    }
    function candidates() {
      return Array.prototype.filter.call(menuRoot.querySelectorAll(FOCUSABLE), visible);
    }
    function focusEl(el) {
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    function box(el) { // a radio or checkbox is measured by its label, which is what players see
      var lab = /^(radio|checkbox)$/.test(el.type) && el.closest("label");
      return (lab || el).getBoundingClientRect();
    }
    function gap(a0, a1, b0, b1) { return Math.max(0, Math.max(a0, b0) - Math.min(a1, b1)); }
    function moveFocus(dx, dy) {
      var list = candidates();
      if (!list.length) return;
      var cur = document.activeElement;
      if (!cur || list.indexOf(cur) < 0) {
        focusEl(menuRoot.querySelector("[data-ml-default]") || list[0]);
        return;
      }
      if (cur.type === "range" && dx) { // sliders take left/right
        cur.value = +cur.value + dx * (+cur.step || 1);
        cur.dispatchEvent(new Event("input", { bubbles: true }));
        cur.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      var r = box(cur);
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var best = null, bestScore = Infinity;
      list.forEach(function (el) {
        if (el === cur) return;
        var q = box(el);
        var ex = q.left + q.width / 2, ey = q.top + q.height / 2;
        var along = dx ? (ex - cx) * dx : (ey - cy) * dy;
        if (along <= 4) return;
        // Prefer buttons that line up with this one (overlap across the move), then the nearest.
        var over = dx ? gap(r.top, r.bottom, q.top, q.bottom) : gap(r.left, r.right, q.left, q.right);
        var off = dx ? Math.abs(ey - cy) : Math.abs(ex - cx);
        var score = along + over * 3 + off * 0.2;
        if (score < bestScore) { bestScore = score; best = el; }
      });
      if (best) focusEl(best);
    }
    function menuBack() {
      var b = menuRoot && menuRoot.querySelector("[data-ml-back]");
      if (b && visible(b)) b.click();
      else if (opts.onMenuBack) opts.onMenuBack();
    }
    function typing() {
      var el = document.activeElement;
      if (!el) return false;
      if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
      return el.tagName === "INPUT" && !/^(button|checkbox|radio|range|submit|reset)$/.test(el.type);
    }
    // Keyboard: arrows move focus in menus (Enter and Space already press buttons natively);
    // Esc/Backspace is Back while a menu is open; Esc/P is the pause key during play, P in menus.
    function has(act, code) { return !!actions[act] && actions[act].keys.indexOf(code) >= 0; }
    function onKey(e) {
      if (typing() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (menuRoot) {
        if (has("back", e.code)) { e.preventDefault(); menuBack(); return; }
        if (has("pause", e.code)) { e.preventDefault(); pauseKey(); return; }
        if (e.target && e.target.type === "radio" && /^Arrow/.test(e.code)) return; // radios move natively
        var d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
        if (d) { e.preventDefault(); moveFocus(d[0], d[1]); }
        return;
      }
      if (has("pause", e.code)) { e.preventDefault(); pauseKey(); }
    }
    function pauseKey() { if (opts.onPauseKey) opts.onPauseKey(); }
    addEventListener("keydown", onKey);

    // ----- Pause triggers -----
    function pause() { if (opts.onPause) opts.onPause(); }
    function onHidden() { if (document.hidden) pause(); }
    function onDisconnect(e) {
      var src = "pad:" + e.gamepad.index;
      if (slots.indexOf(src) >= 0 || players === 1) pause();
    }
    function onConnect() { tvCheck(); }
    document.addEventListener("visibilitychange", onHidden);
    addEventListener("blur", pause);
    addEventListener("gamepaddisconnected", onDisconnect);
    addEventListener("gamepadconnected", onConnect);

    function tvCheck() {
      if (tvAsked || touchSeen || lastKind !== "pad") return;
      if ((store(SKEY) || {}).text) return;
      if (Math.max(screen.width, innerWidth) >= 1280) tvAsked = true;
    }

    // ----- The helper's own loop: menus, joining, Start, device tracking -----
    function loop() {
      if (!alive) return;
      requestAnimationFrame(loop);
      var all = pads();
      if (!all.length) return;
      var t = performance.now();
      all.forEach(function (pad) {
        var src = "pad:" + pad.index;
        var was = menuPrev[src] || {};
        var st = {};
        ["confirm", "back", "pause", "up", "down", "left", "right"].forEach(function (a) { st[a] = readSource(src, a); });
        var any = pad.buttons.some(function (b) { return b.pressed; }) ||
          pad.axes.some(function (v) { return Math.abs(v) > 0.5; });
        if (any) { setKind("pad"); lastPad = pad.index; tvCheck(); }
        menuPrev[src] = st;
        var hit = function (a) { return st[a] && !was[a]; };
        if (joinWait.length && hit("confirm") && slots.indexOf(src) < 0) {
          var j = joinWait.shift();
          slots[j.slot] = src;
          if (j.cb) j.cb(src);
          return;
        }
        if (hit("pause")) pauseKey();
        if (!menuRoot) return;
        var dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
        for (var d in dirs) {
          var key = src + d;
          if (hit(d)) { moveFocus(dirs[d][0], dirs[d][1]); repeatAt[key] = t + 400; }
          else if (st[d] && t >= (repeatAt[key] || Infinity)) { moveFocus(dirs[d][0], dirs[d][1]); repeatAt[key] = t + 120; }
          else if (!st[d]) repeatAt[key] = Infinity;
        }
        if (hit("confirm")) {
          var el = document.activeElement;
          if (el && menuRoot.contains(el) && el !== document.body) el.click();
          else moveFocus(0, 1);
        }
        if (hit("back")) menuBack();
      });
    }
    requestAnimationFrame(loop);

    // Keyboard joins too: the first Enter or Space from the keyboard claims a waiting slot.
    function onJoinKey(e) {
      if (!joinWait.length || slots.indexOf("kb") >= 0) return;
      var a = actions.confirm;
      if (a && a.keys.indexOf(e.code) >= 0) {
        var j = joinWait.shift();
        slots[j.slot] = "kb";
        e.preventDefault();
        if (j.cb) j.cb("kb");
      }
    }
    addEventListener("keydown", onJoinKey, true);

    var api = {
      version: VERSION,
      actions: actions,
      update: function () { prev = now; now = snapshot(); seenTaps = Object.assign({}, taps); },
      down: function (act, p) { return test(now, act, p); },
      pressed: function (act, p) { return edge(act, p, true); },
      released: function (act, p) { return edge(act, p, false); },
      move: function (p) { return stickOf(p, 0, 1, true); },
      aim: function (p) { return stickOf(p, 2, 3, false); },
      menu: function (el) {
        menuRoot = el || null;
        if (menuRoot && lastKind !== "mouse" && lastKind !== "touch" && !menuRoot.contains(document.activeElement)) moveFocus(0, 0);
      },
      join: function (slot, cb) { slots[slot] = null; joinWait.push({ slot: slot, cb: cb }); },
      cancelJoin: function () { joinWait = []; },
      assign: function (slot, src) { slots[slot] = src; },
      source: function (slot) { return slots[slot] || null; },
      sources: sources,
      family: function (p) {
        var src = srcOf(p);
        return src && src !== "kb" ? family(padBy(+src.slice(4))) : "generic";
      },
      device: function (p) {
        if (typeof p === "string") return p === "kb" ? "keyboard" : "pad";
        if (p === undefined || players === 1) return lastKind;
        var src = slots[p];
        return !src ? lastKind : src === "kb" ? "keyboard" : "pad";
      },
      label: function (act, p, kind) {
        var a = actions[act];
        if (!a) return "";
        kind = kind || api.device(p);
        if (kind === "pad") {
          var fam = api.family(p);
          return (a.pad || []).map(function (b) { return padButtonName(fam, swapButton(b)); }).join(" / ") ||
            (a.axis ? "Left stick" : "");
        }
        if (kind === "touch") return a.touch || "";
        var seen = {};
        return a.keys.map(keyName).filter(function (k) { return seen[k] ? false : (seen[k] = true); }).join(" / ");
      },
      controlsTable: function (o) {
        o = o || {};
        var cols = [["keyboard", "Keyboard"], ["pad", "Controller"], ["touch", "Touch"]];
        var first = api.device();
        if (first === "mouse") first = "keyboard";
        cols.sort(function (x, y) { return (y[0] === first) - (x[0] === first); });
        if (o.touch === false) cols = cols.filter(function (c) { return c[0] !== "touch"; });
        var t = document.createElement("table");
        t.className = "ml-controls";
        var cls = function (i) { return i ? " class='ml-other'" : ""; }; // phones show only the device in use
        var head = "<thead><tr><th scope='col'>Action</th>" + cols.map(function (c, i) { return "<th scope='col'" + cls(i) + ">" + c[1] + "</th>"; }).join("") + "</tr></thead><tbody>";
        var rows = "";
        (o.actions || Object.keys(actions)).forEach(function (act) {
          var a = actions[act];
          if (!a || !a.label) return;
          rows += "<tr><th scope='row'>" + esc(a.label) + "</th>" + cols.map(function (c, i) {
            var txt = api.label(act, undefined, c[0]);
            if (c[0] === "touch") return "<td" + cls(i) + ">" + esc(txt || "—") + "</td>";
            return "<td" + cls(i) + ">" + (txt ? txt.split(" / ").map(function (k) { return "<kbd>" + esc(k) + "</kbd>"; }).join(" ") : "—") + "</td>";
          }).join("") + "</tr>";
        });
        t.innerHTML = head + rows + "</tbody>";
        return t;
      },
      rumble: function (p, ms, strength) {
        if (!current.rumble) return;
        var src = srcOf(p);
        var pad = src && src !== "kb" ? padBy(+src.slice(4)) : null;
        var act = pad && pad.vibrationActuator;
        if (!act || !act.playEffect) return;
        var s = strength == null ? 0.6 : strength;
        act.playEffect("dual-rumble", { duration: ms || 120, strongMagnitude: s, weakMagnitude: s }).catch(function () {});
      },
      tvHint: function () { if (tvAsked === true) { tvAsked = "done"; return true; } return false; },
      destroy: function () {
        alive = false;
        removeEventListener("keydown", onKey);
        removeEventListener("keydown", onJoinKey, true);
        document.removeEventListener("visibilitychange", onHidden);
        removeEventListener("blur", pause);
        removeEventListener("gamepaddisconnected", onDisconnect);
        removeEventListener("gamepadconnected", onConnect);
        helpers = helpers.filter(function (h) { return h !== api; });
      },
    };
    helpers.push(api);
    return api;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }

  // ---------- Settings panel ----------
  var ROWS = {
    sound: function () { return toggle("sound", "Sound", "On", "Off"); },
    volume: function () {
      return "<fieldset><legend>Volume</legend><input type='range' min='0' max='1' step='0.1' data-set='volume' value='" +
        current.volume + "' aria-label='Volume'></fieldset>";
    },
    text: function () { return choice("text", "Text size", [["normal", "Normal"], ["large", "Large"], ["tv", "TV"]]); },
    motion: function () { return choice("motion", "Motion", [["auto", "Follow my device"], ["reduced", "Reduced"], ["full", "Full"]]); },
    shake: function () { return toggle("shake", "Screen shake", "On", "Off"); },
    swap: function () { return toggle("swap", "Swap confirm and back (for Nintendo-style controllers)", "On", "Off"); },
    rumble: function () { return toggle("rumble", "Controller rumble", "On", "Off"); },
  };
  var panelN = 0;
  function choice(key, title, opts) {
    var n = "ml-set-" + key + "-" + ++panelN;
    return "<fieldset><legend>" + title + "</legend>" + opts.map(function (o) {
      return "<label><input type='radio' name='" + n + "' data-set='" + key + "' value='" + o[0] + "'" +
        (String(current[key]) === o[0] ? " checked" : "") + "> " + o[1] + "</label>";
    }).join("") + "</fieldset>";
  }
  function toggle(key, title, on, off) {
    return choice(key, title, [["true", on], ["false", off]]);
  }
  function settingsPanel(o) {
    injectCSS();
    var div = document.createElement("div");
    div.className = "ml-settings";
    var rows = (o && o.rows) || ["sound", "volume", "text", "motion", "shake", "swap", "rumble"];
    div.innerHTML = rows.map(function (r) { return ROWS[r] ? ROWS[r]() : ""; }).join("");
    div.addEventListener("change", function (e) { save(e.target); });
    div.addEventListener("input", function (e) { if (e.target.type === "range") save(e.target); });
    function save(el) {
      var key = el.getAttribute("data-set");
      if (!key) return;
      var v = el.value;
      var patch = {};
      patch[key] = v === "true" ? true : v === "false" ? false : el.type === "range" ? +v : v;
      settings.set(patch);
    }
    return div;
  }

  ML.input = {
    version: VERSION,
    create: create,
    settings: settings,
    settingsPanel: settingsPanel,
    pads: pads,
    family: family,
    buttonName: padButtonName,
    keyName: keyName,
    tvHint: function () { return helpers.some(function (h) { return h.tvHint(); }); },
  };
  window.MLInput = ML.input;
})();
