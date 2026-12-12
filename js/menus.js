/* MemoryLeak Games shared dialogs, version 2 (Dec 12, 2026). Goes with js/input.js; the same file in every game.
 * v2: up and down scroll a long How to play dialog (it has only one button to focus).
 * Adds the studio-standard How to play and Settings dialogs, the TV tip, the Full screen button, and the glue
 * between the input helper and a game's own screens. Classic script, no dependencies except input.js.
 *
 * var menus = ML.menus({
 *   input: ML.input.create({...}),
 *   screen: function () {},        // the open menu element (gets D-pad focus), or null during play
 *   help: "<p>...</p>",            // rules, as HTML (or a function returning it)
 *   table: ["move", "fire"],       // actions shown in the controls table (each needs a label)
 *   tableTouch: true,              // false leaves out the Touch column
 *   rows: [...],                   // settings rows to show (default: all)
 *   extra: function () {},         // the game's own settings, as an element (optional)
 *   apply: function (s, zoom) {},  // settings changed (also called once at the start, and on resize)
 *   oldMute: "key",                // the game's old localStorage mute key ("1" = muted); carried over once
 *   beforeOpen: function () {},    // a dialog is about to open (pause a running game here)
 *   frame: function (io) {},       // every frame when no menu is open and none was last frame:
 * });                              //   io.hit(action) pressed on a controller, io.held(action), io.move()
 *
 * menus.help(), menus.settings(), menus.top() -> the open dialog or null, menus.mute(), menus.fullScreen().
 * Buttons with data-ml-help, data-ml-settings or data-ml-full are wired up for you.
 * CSS: --ml-zoom on <html> is how much to zoom the game's frame (1, 1.25, or body text at 1/30 of the height for
 * TV), held back so small screens still fit. html.ml-pad = a controller was used last.
 */
(function () {
  "use strict";
  var ML = (window.ML = window.ML || {});
  if (ML.menus) return;
  var root = document.documentElement;

  var CSS =
    ".ml-dlg{box-sizing:border-box;width:min(680px,calc((100vw - 20px - 2*var(--ml-safe,0px))/var(--ml-zoom,1)));max-width:none;" +
    "max-height:calc((100dvh - 12px - 2*var(--ml-safe,0px))/var(--ml-zoom,1));margin:auto;padding:0;overflow:hidden;zoom:var(--ml-zoom,1);" +
    "background:#FAF7F0;color:#1E2328;border:3px solid #000;border-radius:0;box-shadow:5px 5px 0 #000;" +
    "font:400 16px/1.4 Rubik,system-ui,sans-serif;text-align:left;user-select:text;-webkit-user-select:text}" +
    ".ml-dlg[open]{display:flex;flex-direction:column}" +
    ".ml-dlg::backdrop{background:rgba(20,24,28,.6)}" +
    ".ml-dlg *{box-sizing:border-box}" +
    ".ml-dlg header{flex:none;display:flex;align-items:center;gap:10px;padding:6px 8px 6px 16px;background:#EFE7D3;border-bottom:3px solid #000}" +
    ".ml-dlg h2{flex:1;margin:0;font:800 24px/1.1 Rubik,system-ui,sans-serif;color:#1E2328}" +
    ".ml-dlg-body{flex:1 1 auto;min-height:0;overflow:auto;padding:12px 16px 16px;touch-action:pan-y;overscroll-behavior:contain}" +
    ".ml-dlg p{margin:0 0 10px}.ml-dlg ul{margin:0 0 12px;padding-left:20px}.ml-dlg li{margin:0 0 5px}" +
    ".ml-dlg .ml-note{margin:14px 0 0;font-size:14px;color:#4C5966}" +
    ".ml-dlg .ml-dbtn{min-height:44px;min-width:44px;padding:6px 14px;font:700 16px/1.1 Rubik,system-ui,sans-serif;color:#000;" +
    "background:#FFC845;border:3px solid #000;border-radius:0;box-shadow:3px 3px 0 #000;cursor:pointer}" +
    ".ml-dlg .ml-dbtn:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #000}" +
    ".ml-dlg .ml-full{margin-top:14px;background:#fff}" +
    "html.ml-tv .ml-dlg .ml-dbtn{min-height:48px}" +
    "html .ml-dlg :focus-visible,html.ml-nav .ml-dlg :focus{outline:4px solid #3DA5F4;outline-offset:2px}" +
    "html.ml-nav .ml-dlg label:has(input:focus){outline:4px solid #3DA5F4;outline-offset:2px}" +
    "html.ml-nav .ml-dlg label input:focus{outline:none}" +
    ".ml-dlg kbd{font-family:Rubik,system-ui,sans-serif;white-space:nowrap}" +
    ".ml-arcade{zoom:var(--ml-zoom,1)}html.ml-tv .ml-arcade.corner{margin:calc(var(--ml-safe)/var(--ml-zoom,1))}" +
    ".ml-tip{position:fixed;left:50%;bottom:max(16px,var(--ml-safe,0px));transform:translateX(-50%);z-index:60;padding:10px 16px;" +
    "background:#FFC845;color:#000;border:3px solid #000;box-shadow:5px 5px 0 #000;font:600 18px/1.3 Rubik,system-ui,sans-serif}" +
    "@media (max-height:340px){.ml-dlg header{padding:2px 6px 2px 12px}.ml-dlg h2{font-size:19px}.ml-dlg .ml-dbtn{min-height:36px}" +
    ".ml-dlg-body{padding:8px 12px 12px}}";

  function dialog(title) {
    var d = document.createElement("dialog");
    d.className = "ml-dlg";
    d.innerHTML = "<header><h2></h2><button type='button' class='ml-dbtn' data-ml-back>Done</button></header>" +
      "<div class='ml-dlg-body' tabindex='-1'></div>";
    d.setAttribute("aria-label", title);
    d.querySelector("h2").textContent = title;
    d.body = d.lastChild;
    d.querySelector("[data-ml-back]").onclick = function () { d.close(); };
    // Taps and keys inside a dialog must not reach the game's own window and document listeners.
    ["pointerdown", "pointermove", "pointerup", "touchmove"].forEach(function (t) {
      d.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
    document.body.appendChild(d);
    return d;
  }

  ML.menus = function (o) {
    var input = o.input, settings = ML.input.settings, opener = null;
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    var helpDlg = dialog("How to play"), setDlg = dialog("Settings");

    function top() { return setDlg.open ? setDlg : helpDlg.open ? helpDlg : null; }
    function open(d, fill) {
      if (d.open) return;
      if (!top()) {
        if (o.beforeOpen) o.beforeOpen();
        opener = document.activeElement;
      }
      d.body.textContent = "";
      fill(d.body);
      d.showModal();
      d.body.scrollTop = 0;
      sync();
    }
    [helpDlg, setDlg].forEach(function (d) {
      d.addEventListener("close", function () {
        sync();
        if (!top() && opener && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
      });
    });

    function help() {
      open(helpDlg, function (b) {
        var rules = document.createElement("div");
        rules.innerHTML = typeof o.help === "function" ? o.help() : o.help;
        b.appendChild(rules);
        var table = input.controlsTable({ actions: o.table, touch: o.tableTouch });
        Array.prototype.forEach.call(table.querySelectorAll("td"), function (td) { // shorter names for directions
          var k = td.textContent.trim().split(/\s+(?!up|down|left|right)/).join(" ");
          if (k === "D-pad up D-pad down D-pad left D-pad right") td.innerHTML = "<kbd>D-pad</kbd> <kbd>Left stick</kbd>";
          else if (/^↑ ↓ ← → W S A D$/.test(k)) td.innerHTML = "<kbd>Arrow keys</kbd> <kbd>WASD</kbd>";
          else if (/^↑ ↓ ← →$/.test(k)) td.innerHTML = "<kbd>Arrow keys</kbd>";
        });
        b.appendChild(table);
      });
    }
    function fullOk() { return !!(root.requestFullscreen && document.fullscreenEnabled); }
    function fullScreen() {
      if (!fullOk()) return;
      var p = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
      if (p && p.catch) p.catch(function () { tip("Press F11 for full screen."); }); // a controller press alone isn't enough in some browsers
    }
    function fullLabel(b) { b.textContent = document.fullscreenElement ? "Leave full screen" : "Full screen"; }
    function openSettings() {
      open(setDlg, function (b) {
        b.appendChild(ML.input.settingsPanel(o.rows ? { rows: o.rows } : undefined));
        if (o.extra) b.appendChild(o.extra());
        if (fullOk()) {
          var f = document.createElement("button");
          f.type = "button"; f.className = "ml-dbtn ml-full"; fullLabel(f);
          f.onclick = fullScreen;
          b.appendChild(f);
        }
        var n = document.createElement("p");
        n.className = "ml-note";
        n.textContent = "These settings are shared by every MemoryLeak game in this browser.";
        b.appendChild(n);
      });
    }
    document.addEventListener("fullscreenchange", function () {
      var f = setDlg.querySelector(".ml-full");
      if (f) fullLabel(f);
    });
    function tip(text) {
      var t = document.createElement("p");
      t.className = "ml-tip"; t.setAttribute("role", "status"); t.textContent = text;
      (top() || document.body).appendChild(t);
      setTimeout(function () { t.remove(); }, 8000);
    }
    function mute() { settings.set({ sound: !settings.get().sound }); }

    function apply() {
      var s = settings.get(), w = innerWidth, h = innerHeight;
      var want = s.text === "tv" ? Math.max(1.6, h / 30 / 16) : s.text === "large" ? 1.25 : 1;
      var zoom = Math.max(1, Math.min(want, w / 340, h / 260)); // never zoom a small screen until nothing fits
      root.style.setProperty("--ml-zoom", zoom.toFixed(3));
      // The 5% TV margin is for TVs, which can crop the picture; a phone needs the room.
      root.style.setProperty("--ml-safe", s.text === "tv" && Math.min(w, h) >= 600 ? "5vmin" : "0px");
      if (o.apply) o.apply(s, zoom);
    }

    // The helper's menu focus follows whichever dialog or screen is open.
    var lastMenu;
    function sync() {
      var m = top() || o.screen() || null;
      if (m !== lastMenu) { lastMenu = m; input.menu(m); }
      return m;
    }
    function pads() { return input.sources().filter(function (s) { return s !== "kb"; }); }
    var io = {
      hit: function (a) { return pads().some(function (s) { return input.pressed(a, s); }); },
      held: function (a) { return pads().some(function (s) { return input.down(a, s); }); },
      move: function () { // controllers only: the game reads its own keys
        var x = 0, y = 0;
        pads().forEach(function (s) { var v = input.move(s); x += v.x; y += v.y; });
        return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
      },
    };
    function loop() {
      requestAnimationFrame(loop);
      var was = lastMenu, m = sync();
      input.update();
      root.classList.toggle("ml-pad", input.device() === "pad");
      if (helpDlg.open) helpDlg.body.scrollTop += input.move().y * 9;
      if (ML.input.tvHint()) tip("Playing on a TV? Settings has a TV text size.");
      if (io.hit("help")) { if (helpDlg.open) helpDlg.close(); else if (!top()) help(); return; }
      // Not on the frame a menu closes, so the press that closed it doesn't also act in the game.
      if (!m && !was && o.frame) o.frame(io);
    }
    addEventListener("keydown", function (e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      var el = document.activeElement;
      if (el && (/^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === "INPUT" && !/^(radio|range|checkbox|button)$/.test(el.type)))) return;
      var has = function (a) { return input.actions[a] && input.actions[a].keys.indexOf(e.code) >= 0; };
      if (has("help")) { e.preventDefault(); if (helpDlg.open) helpDlg.close(); else if (!top()) help(); }
      else if (has("mute")) mute();
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ml-help],[data-ml-settings],[data-ml-full]");
      if (!b) return;
      if (b.hasAttribute("data-ml-help")) help();
      else if (b.hasAttribute("data-ml-settings")) openSettings();
      else fullScreen();
    });
    if (!fullOk()) Array.prototype.forEach.call(document.querySelectorAll("[data-ml-full]"), function (b) { b.hidden = true; });

    try { // before the shared Settings each game had its own mute; carry it over once
      var shared = JSON.parse(localStorage.getItem("ml.settings") || "{}") || {};
      if (o.oldMute && !("sound" in shared) && localStorage.getItem(o.oldMute) === "1") settings.set({ sound: false });
    } catch (e) { /* storage off */ }
    settings.onChange(apply);
    addEventListener("resize", apply);
    apply();
    requestAnimationFrame(loop);

    return { help: help, settings: openSettings, top: top, mute: mute, fullScreen: fullScreen, tip: tip, sync: sync };
  };
})();
