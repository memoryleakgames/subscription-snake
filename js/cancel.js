// The cancel window ("the gauntlet"): a few steps to get through while the snake keeps moving.
(function () {
  "use strict";

  const S = window.SubSnake;
  const sound = S.sound;
  const HOLD = 2;      // seconds on hold
  const DONE = 1.1;    // seconds the "cancelled" message stays

  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  class Cancel {
    constructor(game, el, ui) {
      this.game = game;
      this.el = el;
      this.ui = ui;
      this.body = el.querySelector(".cancel-body");
      this.sub = null;
      el.querySelector(".cancel-x").addEventListener("click", () => { sound.click(); this.close(); });
    }

    get open() {
      return !!this.sub;
    }

    start(sub) {
      if (this.sub === sub) return;
      const n = sub.price < 6 ? 2 : sub.price < 12 ? 3 : 4;
      const pool = ["hold", "survey", "link"];
      if (!sub.deal) pool.push("deal", "deal"); // the deal turns up more often than not
      const picked = [];
      shuffle(pool).forEach((k) => { if (picked.length < n - 1 && picked.indexOf(k) < 0) picked.push(k); });
      this.steps = ["sure"].concat(picked);
      this.i = 0;
      this.sub = sub;
      this.game.target = sub;
      this.game.selected = null;
      this.el.hidden = false;
      sound.windowOpen();
      this.render();
    }

    close() {
      sound.holdStop();
      if (this.game.target === this.sub) this.game.target = null;
      this.sub = null;
      this.step = null;
      this.el.hidden = true;
    }

    next() {
      sound.click();
      this.i++;
      if (this.i >= this.steps.length) {
        this.game.cancelSub(this.sub);
        sound.cancelled();
        this.step = "done";
        this.t = 0;
        this.renderDone();
      } else this.render();
    }

    // Keyboard 1/2/3 press the window's buttons in order.
    press(n) {
      if (!this.sub) return false;
      const b = this.body.querySelectorAll("[data-key]")[n - 1];
      if (b) b.click();
      return !!b;
    }

    // Controllers (and Q / E) move a highlight along the same buttons, because the D-pad keeps steering.
    pick(step) {
      const list = [...this.body.querySelectorAll("[data-key]")];
      if (!list.length) return;
      const at = list.findIndex((b) => b.classList.contains("on"));
      list.forEach((b) => b.classList.remove("on"));
      list[at < 0 ? (step < 0 ? list.length - 1 : 0) : (at + step + list.length) % list.length].classList.add("on");
    }
    pressPicked() {
      const b = this.sub && this.body.querySelector(".on");
      if (b) b.click();
      return !!b;
    }

    update(dt) {
      if (!this.sub) return;
      if (this.step !== "done" && this.game.subs.indexOf(this.sub) < 0) return this.close();
      if (this.step === "hold") {
        this.t += dt;
        this.bar.style.width = Math.min(100, (this.t / HOLD) * 100) + "%";
        if (this.t >= HOLD) { sound.holdStop(); this.next(); }
      } else if (this.step === "done") {
        this.t += dt;
        if (this.t >= DONE) this.close();
      }
    }
    pauseSound(paused) {
      if (this.step !== "hold") return;
      if (paused) sound.holdStop();
      else sound.holdStart();
    }

    // ---------- Drawing the steps ----------
    head(title, text) {
      const sub = this.sub;
      return (
        '<p class="c-sub"><span class="c-swatch" style="background:' + S.ACCENT[sub.def.color] + '"></span>' +
        "<span>" + sub.def.name + " · " + S.money(this.game.charge(sub)) + "/mo</span></p>" +
        '<p class="c-step">Step ' + (this.i + 1) + " of " + this.steps.length + "</p>" +
        '<h3 class="c-h">' + title + "</h3>" + (text ? '<p class="c-text">' + text + "</p>" : "")
      );
    }

    button(label, cls, fn) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cbtn " + (cls || "");
      b.textContent = label;
      b.addEventListener("click", fn);
      return b;
    }

    keys() {
      this.body.querySelectorAll("button, .c-link").forEach((b, i) => {
        b.dataset.key = i + 1;
        const k = document.createElement("kbd");
        k.textContent = i + 1;
        b.prepend(k);
      });
    }

    render() {
      const k = (this.step = this.steps[this.i]);
      const copy = S.STEPS[k];
      this.body.innerHTML = this.head(copy.title, copy.text);
      const row = document.createElement("div");
      row.className = "c-buttons";
      if (k === "sure") {
        const keep = this.button("Keep my perks", "bright", () => { sound.click(); this.ui.toast("Great choice! Your perks are safe."); this.close(); });
        const yes = this.button("Yes, cancel", "", () => this.next());
        (Math.random() < 0.5 ? [keep, yes] : [yes, keep]).forEach((b) => row.appendChild(b));
      } else if (k === "deal") {
        row.appendChild(this.button("Take the deal", "bright", () => {
          sound.deal();
          this.game.takeDeal(this.sub);
          this.ui.toast("Half price for 3 months. Then we'll see.");
          this.close();
        }));
        row.appendChild(this.button("No thanks", "", () => this.next()));
      } else if (k === "hold") {
        const bar = document.createElement("div");
        bar.className = "c-bar";
        bar.innerHTML = "<span></span>";
        row.appendChild(bar);
        this.bar = bar.firstChild;
        this.t = 0;
        sound.holdStart();
      } else if (k === "survey") {
        shuffle(S.REASONS.slice()).slice(0, 3).forEach((r) => row.appendChild(this.button(r, "", () => this.next())));
        row.classList.add("stack");
      } else if (k === "link") {
        row.classList.add("stack");
        row.appendChild(this.button("Stay subscribed", "bright big", () => { sound.click(); this.ui.toast("Welcome back! You never left."); this.close(); }));
        const a = document.createElement("button");
        a.type = "button";
        a.className = "c-link";
        a.textContent = "continue to cancel";
        a.addEventListener("click", () => this.next());
        row.appendChild(a);
      }
      this.body.appendChild(row);
      this.keys();
      if (this.ui.usingPad()) this.pick(1);
    }

    renderDone() {
      this.body.innerHTML =
        '<h3 class="c-h done">Your subscription has been canceled.</h3>' +
        '<p class="c-text">You did it. Nobody does it. +25</p>';
    }
  }

  S.Cancel = Cancel;
})();
