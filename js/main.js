// DOM wiring: screens, HUD, layout, mouse/touch/keyboard input and the main loop.
(function () {
  "use strict";

  const S = window.SubSnake;
  const $ = (id) => document.getElementById(id);
  const sound = S.sound;
  const BEST_KEY = "subsnake.best";
  const touchFirst = window.matchMedia("(pointer: coarse)").matches;
  const fmt = (n) => n.toLocaleString("en-US");

  let mode = "menu"; // menu | countdown | play | paused | over
  let countT = 0;
  let toastT = 0;
  let layout = { side: false, portrait: false };

  // ---------- HUD and messages ----------
  const ui = {
    usingPad: () => input.device() === "pad",
    hud(g) {
      $("score").textContent = fmt(g.score);
      $("balance").textContent = S.money(g.balance);
      $("bill").innerHTML = S.money(g.bill) + "<small>/mo</small>";
      $("month").textContent = "Month " + g.month;
      $("bal-item").classList.toggle("low", g.bill > g.balance);
    },
    toast(text, secs) {
      const t = $("toast");
      t.textContent = text;
      t.hidden = false;
      toastT = secs || 2.5;
      placeToast();
    },
    dying() {
      cancel.close();
      $("toast").hidden = true;
      input.rumble(undefined, 260, 0.8);
    },
    over(r) {
      const best = loadBest();
      const newBest = r.score > best.score;
      if (newBest) saveBest({ score: r.score, months: r.months });
      $("report-h").textContent = r.reason === "declined" ? "Card declined" : "Tangled up";
      $("report-lead").textContent = r.reason === "declined"
        ? "Your card was declined. Please update your payment method to continue being a snake."
        : "You got tangled up in your own subscriptions.";
      $("report-score").textContent = fmt(r.score);
      $("report-best").hidden = !newBest;
      const facts = [
        ["Months survived", r.months],
        ["Most subscriptions at once", r.longest],
        ["Total spent", S.money(r.spent)],
        ["Canceled", r.cancelled + (r.deals ? " (and " + r.deals + " “deals”)" : "")],
        ["Best score", fmt(Math.max(best.score, r.score))],
      ];
      $("report-facts").innerHTML = facts.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("");
      lastRun = r;
      mode = "over";
      show("report");
    },
  };

  const canvas = $("board");
  const game = new S.Game(canvas, ui);
  const cancel = new S.Cancel(game, $("cancel"), ui);

  // ---------- Saved data (this browser only) ----------
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || { score: 0, months: 0 }; } catch (e) { return { score: 0, months: 0 }; }
  }
  function saveBest(b) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* private mode */ }
    showBest();
  }
  function showBest() {
    const b = loadBest(), line = $("best-line");
    line.hidden = !b.score;
    if (b.score) line.textContent = "Your best: " + fmt(b.score) + " points, " + b.months + (b.months === 1 ? " month." : " months.");
  }

  // ---------- Screens ----------
  // The last finished run, for the Share button.
  let lastRun = null;
  window.MLShare($("share-btn"), () => {
    const months = lastRun.months ? lastRun.months + (lastRun.months === 1 ? " month" : " months") : "less than a month";
    return "I lasted " + months + " in Subscription Snake before " +
      (lastRun.reason === "declined" ? "my card was declined." : "I got tangled up in my own subscriptions.") +
      " Score: " + fmt(lastRun.score) + "\nhttps://memoryleakgames.com/subscription-snake/";
  });

  const SCREENS = ["welcome", "pause", "report"];
  function show(id) {
    SCREENS.forEach((s) => ($(s).hidden = s !== id));
    document.body.classList.toggle("menu", !!id);
    const btn = id && $(id).querySelector(".btn.primary");
    if (btn) btn.focus({ preventScroll: true });
  }

  function startRun() {
    sound.unlock();
    cancel.close();
    layoutNow();
    game.reset(layout.portrait ? 14 : 24, layout.portrait ? 24 : 14);
    layoutNow();
    show(null);
    $("toast").hidden = true;
    sound.start();
    countdown();
  }
  function countdown() {
    // Phones get a moment to settle their grip; keyboards are ready already.
    if (touchFirst) {
      mode = "countdown";
      countT = 3;
      $("count").hidden = false;
      $("count").textContent = "3";
    } else mode = "play";
  }
  function pause() {
    if (mode !== "play" && mode !== "countdown") return;
    mode = "paused";
    $("count").hidden = true;
    cancel.pauseSound(true);
    show("pause");
  }
  function resume() {
    sound.unlock();
    show(null);
    cancel.pauseSound(false);
    countdown();
  }

  $("start-btn").addEventListener("click", startRun);
  $("again-btn").addEventListener("click", startRun);
  $("restart-btn").addEventListener("click", startRun);
  $("resume-btn").addEventListener("click", resume);
  $("quit-btn").addEventListener("click", toTitle);
  $("title-btn").addEventListener("click", toTitle);
  $("pause-btn").addEventListener("click", () => { sound.click(); pause(); });
  $("mute-btn").addEventListener("click", () => { sound.unlock(); menus.mute(); });

  function showMuted(m) {
    const b = $("mute-btn");
    b.textContent = m ? "🔇" : "🔊";
    b.setAttribute("aria-pressed", String(m));
    b.setAttribute("aria-label", m ? "Sound off (M)" : "Sound on (M)");
  }

  // ---------- Layout ----------
  // The board is 24x14 on wide screens and 14x24 on tall ones; cells are whole CSS pixels.
  // Wide-but-short screens (phones held sideways) put the HUD in a side panel; others put it on top.
  // Large and TV text zoom the HUD and windows by `zoom`; on a TV everything also stays `edge` px from the sides.
  const PAD = 8, BORDER = 3, SIDE_W = 190, TOP_H = 56;
  let zoom = 1, edge = PAD;
  function layoutNow() {
    const vv = window.visualViewport;
    const W = Math.floor(vv ? vv.width : innerWidth), H = Math.floor(vv ? vv.height : innerHeight);
    const portrait = H > W * 1.05;
    if (game.snake && portrait !== (game.cols < game.rows)) game.transpose();
    const cols = game.snake ? game.cols : portrait ? 14 : 24;
    const rows = game.snake ? game.rows : portrait ? 24 : 14;
    const b = 2 * BORDER;
    const tSide = Math.floor(Math.min((W - SIDE_W * zoom - 2 * edge - PAD - b) / cols, (H - 2 * edge - b) / rows));
    const tTop = Math.floor(Math.min((W - 2 * edge - b) / cols, (H - TOP_H * zoom - 2 * edge - PAD - b) / rows));
    const side = !portrait && tSide > tTop;
    const T = Math.max(8, Math.min(side ? tSide : tTop, 56));
    layout = { side, portrait, W, H, T };
    document.body.classList.toggle("side", side);
    document.body.classList.toggle("portrait", portrait);
    const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    game.cols = cols;
    game.rows = rows;
    game.resize(T, dpr);
    // Sideways phones: the side panel takes whatever the board leaves (it also holds the cancel window).
    $("hud").style.width = (side ? Math.max(SIDE_W * zoom, Math.min(300 * zoom, W - cols * T - b - 2 * edge - PAD)) : cols * T + b) / zoom + "px";
    document.documentElement.style.setProperty("--T", T + "px");
    game.render();
    if (cancel.open) placeCancel();
    if (!$("toast").hidden) placeToast();
  }
  window.addEventListener("resize", layoutNow);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", layoutNow);

  // The cancel window sits in the side panel, or over the half of the board away from the head.
  function placeCancel() {
    const el = $("cancel");
    const st = { // the window is zoomed, so its own lengths are divided back
      set left(v) { el.style.left = v; }, set top(v) { el.style.top = v; },
      set width(v) { el.style.width = v; }, set maxHeight(v) { el.style.maxHeight = v; },
    };
    const px = (n) => n / zoom + "px";
    st.left = st.top = st.width = st.maxHeight = "";
    if (layout.side) {
      const r = $("hud").getBoundingClientRect();
      st.left = px(r.left);
      st.top = px(edge);
      st.width = px(r.width);
      st.maxHeight = px(layout.H - 2 * edge);
      return;
    }
    const br = canvas.getBoundingClientRect();
    const head = game.snake[0];
    if (!layout.portrait) {
      const w = Math.min(340 * zoom, Math.max(220 * zoom, br.width * 0.45));
      const leftHalf = head.x >= game.cols / 2;
      st.width = px(w);
      st.left = px(leftHalf ? br.left + 8 : br.right - w - 8);
      st.top = px(br.top + 8);
      st.maxHeight = px(br.height - 16);
    } else {
      const topHalf = head.y >= game.rows / 2;
      st.width = px(br.width - 16);
      st.left = px(br.left + 8);
      st.maxHeight = px(br.height * 0.46);
      st.top = topHalf ? px(br.top + 8) : "";
      if (!topHalf) st.top = px(br.bottom - Math.min(el.getBoundingClientRect().height || 200, br.height * 0.46) - 8);
    }
  }
  function openCancel(sub) {
    if (!sub || mode !== "play") return;
    cancel.start(sub);
    placeCancel();
    if (!layout.side && layout.portrait) requestAnimationFrame(placeCancel); // height known after render
  }

  // Messages go along the board edge the head is furthest from.
  function placeToast() {
    const t = $("toast");
    const h = game.snake && game.snake[0];
    const nearTop = h ? h.y < game.rows / 2 : false;
    t.classList.toggle("bottom", nearTop);
  }

  // ---------- Input: keyboard ----------
  const DIRS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  };
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    sound.unlock();
    if (menus.top()) return;
    const k = e.key; // Esc, P, M and H: js/input.js and js/menus.js
    if (mode === "play" || mode === "countdown") {
      if (DIRS[k]) {
        e.preventDefault();
        if (mode === "play") game.turn(DIRS[k][0], DIRS[k][1]);
        return;
      }
      if (mode !== "play") return;
      if (k === "x" || k === "X") { cancel.close(); return; }
      if (k >= "1" && k <= "4") { if (cancel.press(+k)) e.preventDefault(); return; }
      if (/^[ceq]$/i.test(k)) { e.preventDefault(); choose(/q/i.test(k) ? -1 : 1, "Enter"); return; }
      if (k === "Enter" || k === " ") { e.preventDefault(); confirm(); }
    }
  });
  // Next or previous: a button in the cancel window when it's open, otherwise a subscription.
  function choose(step, button) {
    if (cancel.open) { cancel.pick(step); return; }
    const subs = game.subs;
    if (!subs.length) { ui.toast("No subscriptions to cancel. Yet."); return; }
    const i = subs.indexOf(game.selected);
    game.selected = subs[i < 0 ? (step > 0 ? 0 : subs.length - 1) : (i + step + subs.length) % subs.length];
    ui.toast(game.selected.def.name + ": " + button + " to cancel");
  }
  function confirm() {
    if (cancel.pressPicked()) return;
    if (game.selected) openCancel(game.selected);
  }

  // ---------- Controllers, How to play and Settings (studio standard: js/input.js and js/menus.js) ----------
  // The D-pad and stick always steer, even with the cancel window open; the bumpers choose, the bottom button presses.
  function pauseKey() {
    if (menus.top()) return;
    if (mode === "paused") resume();
    else pause();
  }
  const input = window.ML.input.create({
    actions: {
      steer: { keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyS", "KeyA", "KeyD"], pad: [12, 13, 14, 15], label: "Steer", touch: "Swipe" },
      prev: { keys: ["KeyQ"], pad: [4], label: "Previous subscription or button" },
      next: { keys: ["KeyC", "KeyE"], pad: [5], label: "Next subscription or button", touch: "Tap it" },
      confirm: { keys: ["Enter", "Space"], pad: [0], label: "Cancel it, or press the button", touch: "Tap" },
      number: { keys: ["Digit1", "Digit2", "Digit3"], pad: [], label: "Press a cancel button" },
      shut: { keys: ["KeyX"], pad: [1], label: "Close the cancel window", touch: "✕" },
      pause: { keys: ["Escape", "KeyP"], pad: [9], label: "Pause", touch: "❚❚" },
      help: { keys: ["KeyH", "Slash"], pad: [8], label: "How to play" },
      mute: { keys: ["KeyM"], pad: [], label: "Sound on or off", touch: "Sound button" },
    },
    // Phones fire stray blurs, so there only a hidden page or a controller pauses the game.
    onPause() { if (document.hidden || !touchFirst || input.device() === "pad") pause(); },
    onPauseKey: pauseKey,
    onMenuBack() { if (mode === "paused") resume(); },
  });
  const menus = window.ML.menus({
    input,
    screen: () => SCREENS.map($).find((el) => !el.hidden) || null,
    help: "<p>The snake game from your old phone, except every snack is a subscription.</p><ul>" +
      "<li>Every subscription makes you longer, adds to your bill and earns points every month. The edges wrap around.</li>" +
      "<li>Bills come out every 20 seconds. Grab the paycheck after each one. If your card is declined, or you bite yourself, it's over.</li>" +
      "<li>Cancel subscriptions to get shorter and cheaper. They'll try to talk you out of it, and the snake keeps moving.</li></ul>",
    table: ["steer", "prev", "next", "confirm", "number", "shut", "pause", "help", "mute"],
    rows: ["sound", "volume", "text", "motion", "swap", "rumble"],
    oldMute: "subsnake.muted",
    beforeOpen: pause,
    apply(s, z) {
      sound.setVolume(s.volume);
      sound.setMuted(!s.sound);
      showMuted(!s.sound);
      zoom = z;
      edge = Math.max(PAD, s.text === "tv" && Math.min(innerWidth, innerHeight) >= 600 ? Math.min(innerWidth, innerHeight) * 0.05 : 0);
      layoutNow();
    },
    frame(io) {
      if (mode !== "play") return;
      for (const [a, x, y] of [["up", 0, -1], ["down", 0, 1], ["left", -1, 0], ["right", 1, 0]]) {
        if (io.hit(a)) { game.turn(x, y); sound.turn(); }
      }
      if (io.hit("prev")) choose(-1, input.label("confirm", undefined, "pad"));
      if (io.hit("next")) choose(1, input.label("confirm", undefined, "pad"));
      if (io.hit("confirm")) confirm();
      if (io.hit("shut")) cancel.close();
    },
  });

  // ---------- Input: touch and mouse ----------
  // Swipe anywhere (outside buttons and the cancel window) to steer; a short tap on a segment cancels it.
  // A long swipe can turn twice: once the first turn registers, the start point resets.
  const SWIPE = 18, TAP = 12;
  let ptr = null;
  window.addEventListener("pointerdown", (e) => {
    sound.unlock();
    if (mode !== "play" && mode !== "countdown") return;
    if (e.target.closest("button, .cancel, .scrim, a, .ml-arcade")) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, turned: false };
  });
  window.addEventListener("pointermove", (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (Math.abs(e.clientX - ptr.x0) > TAP || Math.abs(e.clientY - ptr.y0) > TAP) ptr.moved = true;
    if (e.pointerType === "mouse" && !(e.buttons & 1)) return;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (Math.abs(dx) > Math.abs(dy)) game.turn(Math.sign(dx), 0);
    else game.turn(0, Math.sign(dy));
    if (mode === "play") sound.turn();
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.turned = true;
  });
  function endPointer(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptr;
    ptr = null;
    if (p.moved || p.turned || e.type === "pointercancel") return;
    const r = canvas.getBoundingClientRect();
    const sub = game.subAt(e.clientX - r.left, e.clientY - r.top);
    if (sub) openCancel(sub);
  }
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);
  // Stop the page from scrolling or zooming under a swipe.
  document.addEventListener("touchmove", (e) => { if (mode === "play" || mode === "countdown") e.preventDefault(); }, { passive: false });

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === "countdown") {
      const before = Math.ceil(countT);
      countT -= dt;
      const after = Math.ceil(countT);
      if (after !== before) {
        if (after > 0) { $("count").textContent = after; sound.countdown(false); }
        else { $("count").hidden = true; sound.countdown(true); mode = "play"; }
      }
    }
    if (mode === "play" || game.state === "dead") {
      game.update(dt);
      cancel.update(dt);
      if (game.state === "play") {
        $("bill-fill").style.width = Math.min(100, (game.monthT / S.TUNING.MONTH) * 100) + "%";
      }
    }
    if (toastT > 0 && mode === "play") {
      toastT -= dt;
      if (toastT <= 0) $("toast").hidden = true;
      else {
        // Move the message out of the way if the head comes near it.
        const t = $("toast"), y = game.snake[0].y, atBottom = t.classList.contains("bottom");
        if (!atBottom && y < 3) t.classList.add("bottom");
        else if (atBottom && y > game.rows - 4) t.classList.remove("bottom");
      }
    }
    if (mode !== "menu") game.render();
    requestAnimationFrame(frame);
  }

  // ---------- Boot ----------
  document.body.classList.toggle("touch", touchFirst);
  showBest();
  layoutNow();
  // A little demo snake behind the start screen.
  function toTitle() {
    mode = "menu";
    cancel.close();
    $("toast").hidden = true;
    $("bill-fill").style.width = "0";
    game.reset(layout.portrait ? 14 : 24, layout.portrait ? 24 : 14);
    game.state = "idle";
    for (let i = 0; i < 4; i++) {
      const d = S.SUBS[[6, 10, 1, 13][i]];
      game.subs.push({ def: d, price: d.price, trial: i === 2 ? 2 : 0, deal: 0 });
      const t = game.snake[game.snake.length - 1];
      game.snake.push({ x: (t.x - 1 + game.cols) % game.cols, y: t.y });
    }
    layoutNow();
    ui.hud(game);
    show("welcome");
  }
  toTitle();
  requestAnimationFrame(frame);

  // Console helpers for testing: SubSnake.debug.month() runs billing day now.
  S.debug = {
    game,
    cancel,
    month() { game.monthT = S.TUNING.MONTH; },
    money(n) { game.balance = n; ui.hud(game); },
  };
})();
