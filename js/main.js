// DOM wiring: screens, HUD, layout, mouse/touch/keyboard input and the main loop.
(function () {
  "use strict";

  const S = window.SubSnake;
  const $ = (id) => document.getElementById(id);
  const sound = S.sound;
  const BEST_KEY = "subsnake.best";
  const MUTE_KEY = "subsnake.muted";
  const touchFirst = window.matchMedia("(pointer: coarse)").matches;
  const fmt = (n) => n.toLocaleString("en-US");

  let mode = "menu"; // menu | countdown | play | paused | over
  let countT = 0;
  let toastT = 0;
  let layout = { side: false, portrait: false };

  // ---------- HUD and messages ----------
  const ui = {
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
        ["Cancelled", r.cancelled + (r.deals ? " (and " + r.deals + " “deals”)" : "")],
        ["Best score", fmt(Math.max(best.score, r.score))],
      ];
      $("report-facts").innerHTML = facts.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("");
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
  $("pause-btn").addEventListener("click", () => { sound.click(); pause(); });
  $("mute-btn").addEventListener("click", () => { sound.unlock(); setMuted(!sound.muted); });

  function setMuted(m) {
    sound.setMuted(m);
    const b = $("mute-btn");
    b.textContent = m ? "🔇" : "🔊";
    b.setAttribute("aria-pressed", String(m));
    b.setAttribute("aria-label", m ? "Sound off (M)" : "Sound on (M)");
    try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch (e) { /* private mode */ }
  }

  // ---------- Layout ----------
  // The board is 24x14 on wide screens and 14x24 on tall ones; cells are whole CSS pixels.
  // Wide-but-short screens (phones held sideways) put the HUD in a side panel; others put it on top.
  const PAD = 8, BORDER = 3, SIDE_W = 190, TOP_H = 56;
  function layoutNow() {
    const vv = window.visualViewport;
    const W = Math.floor(vv ? vv.width : innerWidth), H = Math.floor(vv ? vv.height : innerHeight);
    const portrait = H > W * 1.05;
    if (game.snake && portrait !== (game.cols < game.rows)) game.transpose();
    const cols = game.snake ? game.cols : portrait ? 14 : 24;
    const rows = game.snake ? game.rows : portrait ? 24 : 14;
    const b = 2 * BORDER;
    const tSide = Math.floor(Math.min((W - SIDE_W - 3 * PAD - b) / cols, (H - 2 * PAD - b) / rows));
    const tTop = Math.floor(Math.min((W - 2 * PAD - b) / cols, (H - TOP_H - 3 * PAD - b) / rows));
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
    $("hud").style.width = (side ? Math.max(SIDE_W, Math.min(300, W - cols * T - b - 3 * PAD)) : cols * T + b) + "px";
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
    const st = el.style;
    st.left = st.top = st.width = st.maxHeight = "";
    if (layout.side) {
      const r = $("hud").getBoundingClientRect();
      st.left = r.left + "px";
      st.top = PAD + "px";
      st.width = r.width + "px";
      st.maxHeight = layout.H - 2 * PAD + "px";
      return;
    }
    const br = canvas.getBoundingClientRect();
    const head = game.snake[0];
    if (!layout.portrait) {
      const w = Math.min(340, Math.max(220, br.width * 0.45));
      const leftHalf = head.x >= game.cols / 2;
      st.width = w + "px";
      st.left = (leftHalf ? br.left + 8 : br.right - w - 8) + "px";
      st.top = br.top + 8 + "px";
      st.maxHeight = br.height - 16 + "px";
    } else {
      const topHalf = head.y >= game.rows / 2;
      st.width = br.width - 16 + "px";
      st.left = br.left + 8 + "px";
      st.maxHeight = br.height * 0.46 + "px";
      st.top = topHalf ? br.top + 8 + "px" : "";
      if (!topHalf) st.top = br.bottom - Math.min(el.offsetHeight || 200, br.height * 0.46) - 8 + "px";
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
    const k = e.key;
    if (k === "m" || k === "M") { setMuted(!sound.muted); return; }
    if (mode === "play" || mode === "countdown") {
      if (DIRS[k]) {
        e.preventDefault();
        if (mode === "play") game.turn(DIRS[k][0], DIRS[k][1]);
        return;
      }
      if (k === "p" || k === "P" || k === "Escape") { e.preventDefault(); pause(); return; }
      if (mode !== "play") return;
      if (k === "x" || k === "X") { cancel.close(); return; }
      if (k >= "1" && k <= "4") { if (cancel.press(+k)) e.preventDefault(); return; }
      if (k === "c" || k === "C") {
        e.preventDefault();
        const subs = game.subs;
        if (!subs.length) { ui.toast("No subscriptions to cancel. Yet."); return; }
        const i = subs.indexOf(game.selected);
        game.selected = subs[(i + 1) % subs.length];
        ui.toast(game.selected.def.name + ": Enter to cancel");
        return;
      }
      if ((k === "Enter" || k === " ") && game.selected) { e.preventDefault(); openCancel(game.selected); return; }
      if (k === "Enter" || k === " ") e.preventDefault();
    } else if (mode === "paused" && (k === "p" || k === "P" || k === "Escape")) {
      e.preventDefault();
      resume();
    }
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

  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("blur", () => { if (!touchFirst) pause(); });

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
  try { if (localStorage.getItem(MUTE_KEY) === "1") setMuted(true); } catch (e) { /* private mode */ }
  document.body.classList.toggle("touch", touchFirst);
  showBest();
  layoutNow();
  // Draw a little demo snake behind the start screen.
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
  requestAnimationFrame(frame);

  // Console helpers for testing: SubSnake.debug.month() runs billing day now.
  S.debug = {
    game,
    cancel,
    month() { game.monthT = S.TUNING.MONTH; },
    money(n) { game.balance = n; ui.hud(game); },
  };
})();
