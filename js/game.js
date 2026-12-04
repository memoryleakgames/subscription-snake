// Rules, timing, money, scoring and drawing. main.js owns screens, input and the loop.
(function () {
  "use strict";

  const S = window.SubSnake;
  const sound = S.sound;

  // ---- Tuning (see DESIGN.md) ----
  const BASE = 3;               // plain "you" segments, head included; can't be cancelled
  const START_SPEED = 6;        // moves a second
  const SPEED_STEP = 0.5;       // added every month
  const MAX_SPEED = 13;
  const MONTH = 20;             // seconds between billing days
  const START_BALANCE = 80;
  const PAY = 50;
  const PAY_TTL = 12;           // seconds a paycheque stays on the board
  const TRIAL_BILLS = 2;        // billing days a free trial stays free
  const DEAL_BILLS = 3;         // billing days at half price after taking the retention deal
  const PRICE_UPDATE_EVERY = 4; // months
  const TRIAL_CHANCE = 1 / 3;
  const POINTS = { eat: 10, trial: 30, cancel: 25, pay: 5, month: 20, loyalty: 5 };
  S.TUNING = { BASE, MONTH };

  const money = (n) => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US");
  S.money = money;

  class Game {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ui = ui;
      this.cols = 24;
      this.rows = 14;
      this.T = 20;   // CSS px per cell
      this.dpr = 1;
      this.state = "idle";
    }

    // ---------- Setup ----------
    reset(cols, rows) {
      this.cols = cols;
      this.rows = rows;
      const cy = Math.floor(rows / 2), cx = Math.floor(cols / 2) - 2;
      this.snake = [];
      for (let i = 0; i < BASE; i++) this.snake.push({ x: cx - i, y: cy });
      this.dir = { x: 1, y: 0 };
      this.queue = [];
      this.grow = 0;
      this.subs = [];         // subs[i] rides on snake[BASE + i]
      this.balance = START_BALANCE;
      this.score = 0;
      this.month = 1;
      this.monthT = 0;
      this.speed = START_SPEED;
      this.stepAcc = 0;
      this.bump = 0;          // dollars added by price updates
      this.snack = null;
      this.cheque = null;
      this.floats = [];
      this.target = null;     // subscription being cancelled
      this.selected = null;   // keyboard selection
      this.lastDef = null;
      this.stats = { longest: 0, spent: 0, cancelled: 0, deals: 0, eaten: 0 };
      this.deadT = 0;
      this.reason = "";
      this.time = 0;
      this.spawnSnack();
      this.state = "play";
      this.ui.hud(this);
    }

    // Phone rotated mid-run: mirror the board along its diagonal so nothing collides.
    transpose() {
      const sw = (p) => { const t = p.x; p.x = p.y; p.y = t; };
      this.snake.forEach(sw);
      sw(this.dir);
      this.queue.forEach(sw);
      if (this.snack) sw(this.snack);
      if (this.cheque) sw(this.cheque);
      const c = this.cols; this.cols = this.rows; this.rows = c;
      this.floats = [];
    }

    // ---------- Input ----------
    turn(x, y) {
      if (this.state !== "play") return;
      const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
      if ((x === last.x && y === last.y) || (x === -last.x && y === -last.y)) return;
      if (this.queue.length < 2) this.queue.push({ x, y });
    }

    // The subscription drawn at a canvas point (CSS px), forgiving by one cell for fingers.
    subAt(px, py) {
      const cx = Math.floor(px / this.T), cy = Math.floor(py / this.T);
      let best = null, bestD = 9;
      for (let i = BASE; i < this.snake.length; i++) {
        const s = this.snake[i], sub = this.subs[i - BASE];
        if (!sub) continue;
        const d = Math.abs(s.x - cx) + Math.abs(s.y - cy);
        if (Math.max(Math.abs(s.x - cx), Math.abs(s.y - cy)) <= 1 && d < bestD) { best = sub; bestD = d; }
      }
      return best;
    }

    segOf(sub) {
      const i = this.subs.indexOf(sub);
      return i < 0 ? null : this.snake[BASE + i] || null;
    }

    charge(sub) {
      if (sub.trial > 0) return 0;
      return sub.deal > 0 ? Math.ceil(sub.price / 2) : sub.price;
    }
    get bill() {
      return this.subs.reduce((a, s) => a + this.charge(s), 0);
    }

    // ---------- Cancelling (called by the cancel window) ----------
    cancelSub(sub) {
      const i = this.subs.indexOf(sub);
      if (i < 0) return;
      const seg = this.snake[BASE + i];
      this.subs.splice(i, 1);
      if (this.grow > 0) this.grow--;
      else if (this.snake.length > BASE) this.snake.pop();
      this.score += POINTS.cancel;
      this.stats.cancelled++;
      if (this.selected === sub) this.selected = null;
      if (this.target === sub) this.target = null;
      if (seg) this.float(seg, "Cancelled!", "#fff");
      this.ui.hud(this);
    }
    takeDeal(sub) {
      if (this.subs.indexOf(sub) < 0) return;
      sub.deal = DEAL_BILLS;
      this.stats.deals++;
      const seg = this.segOf(sub);
      if (seg) this.float(seg, "½ price", "#fff");
      if (this.target === sub) this.target = null;
      this.ui.hud(this);
    }

    // ---------- Spawning ----------
    freeCell(avoidHead) {
      const taken = new Set(this.snake.map((p) => p.x + "," + p.y));
      if (this.snack) taken.add(this.snack.x + "," + this.snack.y);
      if (this.cheque) taken.add(this.cheque.x + "," + this.cheque.y);
      const h = this.snake[0];
      for (let tries = 0; tries < 400; tries++) {
        const x = Math.floor(Math.random() * this.cols), y = Math.floor(Math.random() * this.rows);
        if (taken.has(x + "," + y)) continue;
        if (avoidHead && Math.abs(x - h.x) + Math.abs(y - h.y) < 4) continue;
        return { x, y };
      }
      for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (!taken.has(x + "," + y)) return { x, y };
      return null;
    }

    spawnSnack() {
      const cap = this.month <= 2 ? 6 : this.month <= 4 ? 12 : 99;
      const pool = S.SUBS.filter((d) => d.price <= cap && d !== this.lastDef);
      const def = pool[Math.floor(Math.random() * pool.length)];
      this.lastDef = def;
      const cell = this.freeCell(true);
      if (!cell) { this.snack = null; return; }
      this.snack = Object.assign(cell, { def, price: def.price + this.bump, trial: Math.random() < TRIAL_CHANCE });
    }

    spawnCheque() {
      const cell = this.freeCell(true);
      this.cheque = cell ? Object.assign(cell, { ttl: PAY_TTL }) : null;
    }

    float(cell, text, color, delay) {
      this.floats.push({ x: (cell.x + 0.5) * this.T, y: (cell.y + 0.2) * this.T, text, color: color || "#fff", t: -(delay || 0) });
    }

    // ---------- Simulation ----------
    update(dt) {
      this.time += dt;
      this.floats.forEach((f) => (f.t += dt));
      this.floats = this.floats.filter((f) => f.t < 1.1);
      if (this.state === "dead") {
        this.deadT += dt;
        if (this.deadT > 1.4) {
          this.state = "over";
          this.ui.over(this.result());
        }
        return;
      }
      if (this.state !== "play") return;

      if (this.cheque) {
        this.cheque.ttl -= dt;
        if (this.cheque.ttl <= 0) {
          this.float(this.cheque, "Lost in the mail", "#fff");
          this.cheque = null;
          sound.lost();
        }
      }

      this.monthT += dt;
      if (this.monthT >= MONTH) {
        this.monthT -= MONTH;
        this.billingDay();
        if (this.state !== "play") return;
      }

      this.stepAcc += dt * this.speed;
      while (this.stepAcc >= 1 && this.state === "play") {
        this.stepAcc -= 1;
        this.step();
      }
    }

    step() {
      if (this.queue.length) this.dir = this.queue.shift();
      const h = this.snake[0];
      const nx = (h.x + this.dir.x + this.cols) % this.cols;
      const ny = (h.y + this.dir.y + this.rows) % this.rows;
      // The tail moves out of the way this step unless we're growing.
      const end = this.grow > 0 ? this.snake.length : this.snake.length - 1;
      for (let i = 1; i < end; i++) {
        if (this.snake[i].x === nx && this.snake[i].y === ny) return this.die("tangled");
      }
      this.snake.unshift({ x: nx, y: ny });
      if (this.grow > 0) this.grow--;
      else this.snake.pop();

      if (this.snack && this.snack.x === nx && this.snack.y === ny) this.eatSnack();
      if (this.cheque && this.cheque.x === nx && this.cheque.y === ny) {
        this.balance += PAY;
        this.score += POINTS.pay;
        this.float(this.cheque, "+" + money(PAY), "#fff");
        this.cheque = null;
        sound.payday();
        this.ui.hud(this);
      }
    }

    eatSnack() {
      const sn = this.snack;
      const sub = { def: sn.def, price: sn.price, trial: sn.trial ? TRIAL_BILLS : 0, deal: 0 };
      this.subs.push(sub);
      this.grow++;
      this.score += sn.trial ? POINTS.trial : POINTS.eat;
      this.stats.eaten++;
      this.stats.longest = Math.max(this.stats.longest, this.subs.length);
      this.float(sn, sn.trial ? "Free trial!" : "+" + money(sn.price) + "/mo", "#fff");
      this.ui.toast((sn.trial ? "Free trial: " : "Subscribed: ") + sn.def.name);
      sound.eat(sn.trial);
      this.spawnSnack();
      this.ui.hud(this);
    }

    billingDay() {
      let total = 0, loyalty = 0, converted = null;
      sound.billingDay();
      this.subs.forEach((sub, i) => {
        const c = this.charge(sub);
        total += c;
        loyalty += c * POINTS.loyalty;
        const seg = this.snake[BASE + i];
        if (seg && c > 0) this.float(seg, "-" + money(c), "#fff", i * 0.07);
        if (c > 0) sound.charge(i);
        if (sub.trial > 0) {
          sub.trial--;
          if (sub.trial === 0) converted = sub;
        } else if (sub.deal > 0) sub.deal--;
      });
      this.balance -= total;
      this.stats.spent += total;
      this.score += loyalty;
      if (this.balance < 0) {
        this.ui.hud(this);
        return this.die("declined");
      }
      this.score += POINTS.month;
      this.month++;
      this.speed = Math.min(MAX_SPEED, START_SPEED + (this.month - 1) * SPEED_STEP);
      let msg = total ? "Billing day: " + money(total) + " charged" : "Billing day: nothing to pay. Suspicious.";
      if (loyalty) msg += ", +" + loyalty + " loyalty points";
      if ((this.month - 1) % PRICE_UPDATE_EVERY === 0) {
        this.bump++;
        this.subs.forEach((s) => s.price++);
        if (this.snack) this.snack.price++;
        msg = "We're updating our prices to serve you better: everything +$1. Your salary has been reviewed. It is the same.";
        sound.priceUpdate();
      } else if (converted) {
        msg = "Your free trial of " + converted.def.name + " has ended. It's " + money(converted.price) + " a month now. Forever.";
        sound.converted();
      }
      this.ui.toast(msg, 4);
      if (!this.cheque) this.spawnCheque();
      this.ui.hud(this);
    }

    die(reason) {
      this.state = "dead";
      this.reason = reason;
      this.deadT = 0;
      this.target = null;
      if (reason === "declined") sound.declined();
      else sound.crash();
      this.ui.dying(reason);
    }

    result() {
      return {
        reason: this.reason,
        score: this.score,
        months: this.month - 1,
        longest: this.stats.longest,
        spent: this.stats.spent,
        cancelled: this.stats.cancelled,
        deals: this.stats.deals,
        subs: this.subs.length,
      };
    }

    // ---------- Drawing ----------
    resize(T, dpr) {
      this.T = T;
      this.dpr = dpr;
      this.canvas.width = this.cols * T * dpr;
      this.canvas.height = this.rows * T * dpr;
      this.canvas.style.width = this.cols * T + "px";
      this.canvas.style.height = this.rows * T + "px";
    }

    render() {
      const x = this.ctx, P = Math.round(this.T * this.dpr), L = S.LCD;
      x.imageSmoothingEnabled = false;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = L.bg;
      x.fillRect(0, 0, this.canvas.width, this.canvas.height);
      // LCD pixel grid.
      const g = Math.max(1, Math.round(P / 10));
      x.fillStyle = L.dot;
      for (let cy = 0; cy < this.rows; cy++) for (let cx = 0; cx < this.cols; cx++) x.fillRect(cx * P + g, cy * P + g, P - 2 * g, P - 2 * g);
      if (!this.snake) return;

      const blink = Math.floor(this.time * 4) % 2 === 0;

      // Snack.
      if (this.snack) {
        const sn = this.snack;
        const pulse = Math.sin(this.time * 6) > 0 ? 0 : g;
        this.block(sn.x * P + pulse, sn.y * P + pulse, P - 2 * pulse, S.ACCENT[sn.def.color], sn.def.icon);
        if (sn.trial && blink) this.tag(sn.x * P + P / 2, sn.y * P - g, "FREE", P);
      }
      // Paycheque.
      if (this.cheque && (this.cheque.ttl > 3 || blink)) {
        this.block(this.cheque.x * P, this.cheque.y * P, P, "#22AA3A", "cash");
      }

      // Snake body: draw links first so segments look joined.
      const s = this.snake, dead = this.state === "dead" || this.state === "over";
      const youCol = dead && blink && this.reason === "tangled" ? L.mid : L.dark;
      x.fillStyle = L.dark;
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1], b = s[i];
        if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue; // wrapped
        const lx = Math.min(a.x, b.x) * P, ly = Math.min(a.y, b.y) * P;
        if (a.x !== b.x) x.fillRect(lx + P / 2, ly + P * 0.3, P, P * 0.4);
        else x.fillRect(lx + P * 0.3, ly + P / 2, P * 0.4, P);
      }
      for (let i = s.length - 1; i >= 0; i--) {
        const c = s[i];
        const sub = i >= BASE ? this.subs[i - BASE] : null;
        if (sub) {
          const hi = sub === this.target || sub === this.selected;
          if (hi && blink) {
            x.fillStyle = "#FFFFFF";
            x.fillRect(c.x * P - g, c.y * P - g, P + 2 * g, P + 2 * g);
          }
          this.block(c.x * P, c.y * P, P, S.ACCENT[sub.def.color], sub.def.icon);
          if (sub.trial > 0) this.badge(c.x * P, c.y * P, P, String(sub.trial), "#FFFFFF");
          else if (sub.deal > 0) this.badge(c.x * P, c.y * P, P, "½", "#FFC845");
        } else {
          x.fillStyle = youCol;
          x.fillRect(c.x * P + g, c.y * P + g, P - 2 * g, P - 2 * g);
        }
      }
      // Eyes.
      const h = s[0], d = this.dir, e = Math.max(1, Math.round(P / 6));
      x.fillStyle = L.bg;
      const cx = h.x * P + P / 2, cy = h.y * P + P / 2;
      const fx = d.x * P * 0.18, fy = d.y * P * 0.18, sx = -d.y * P * 0.2, sy = d.x * P * 0.2;
      x.fillRect(Math.round(cx + fx + sx - e / 2), Math.round(cy + fy + sy - e / 2), e, e);
      x.fillRect(Math.round(cx + fx - sx - e / 2), Math.round(cy + fy - sy - e / 2), e, e);
      if (dead && this.reason === "declined") this.stamp("DECLINED");

      // Floating text.
      const fs = Math.max(11, Math.round(this.T * 0.55)) * this.dpr;
      x.font = "700 " + fs + "px Rubik, system-ui, sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.lineJoin = "round";
      this.floats.forEach((f) => {
        if (f.t < 0) return;
        const k = f.t / 1.1;
        const half = x.measureText(f.text).width / 2 + 3 * this.dpr;
        const fx2 = Math.max(half, Math.min(this.canvas.width - half, f.x * this.dpr));
        const fy2 = Math.max(fs * 0.6, (f.y - k * this.T * 1.6) * this.dpr);
        x.globalAlpha = 1 - k * k;
        x.lineWidth = 3 * this.dpr;
        x.strokeStyle = "#000";
        x.strokeText(f.text, fx2, fy2);
        x.fillStyle = f.color;
        x.fillText(f.text, fx2, fy2);
      });
      x.globalAlpha = 1;
    }

    // A flat block with a black outline and an 8x8 icon.
    block(px, py, size, fill, icon) {
      const x = this.ctx;
      const g = Math.max(1, Math.round(size / 20)), o = Math.max(1, Math.round(size / 14));
      x.fillStyle = "#000";
      x.fillRect(px + g, py + g, size - 2 * g, size - 2 * g);
      x.fillStyle = fill;
      x.fillRect(px + g + o, py + g + o, size - 2 * g - 2 * o, size - 2 * g - 2 * o);
      const sc = Math.max(1, Math.floor((size - 2 * g - 2 * o - 2) / 8));
      const spr = S.sprite(icon, sc);
      x.drawImage(spr, Math.round(px + (size - spr.width) / 2), Math.round(py + (size - spr.height) / 2));
    }

    // A tiny corner badge (trial countdown, deal).
    badge(px, py, P, text, bg) {
      const x = this.ctx, b = Math.round(P * 0.42);
      x.fillStyle = "#000";
      x.fillRect(px + P - b, py, b, b);
      x.fillStyle = bg;
      x.fillRect(px + P - b + 1 * this.dpr, py + 1 * this.dpr, b - 2 * this.dpr, b - 2 * this.dpr);
      x.fillStyle = "#000";
      x.font = "800 " + Math.round(b * 0.8) + "px Rubik, system-ui, sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text, px + P - b / 2, py + b / 2 + this.dpr);
    }

    tag(cx, bottom, text, P) {
      const x = this.ctx, fs = Math.max(9 * this.dpr, Math.round(P * 0.36));
      x.font = "800 " + fs + "px Rubik, system-ui, sans-serif";
      const w = x.measureText(text).width + fs * 0.6, h = fs * 1.2;
      let left = Math.max(0, Math.min(this.canvas.width - w, cx - w / 2));
      let top = bottom - h;
      if (top < 0) top = bottom + P + 2 * this.dpr;
      x.fillStyle = "#000";
      x.fillRect(left, top, w, h);
      x.fillStyle = "#FFC845";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text, left + w / 2, top + h / 2 + this.dpr);
    }

    stamp(text) {
      const x = this.ctx, W = this.canvas.width, H = this.canvas.height;
      const fs = Math.round(Math.min(W / 8, H / 4));
      x.save();
      x.translate(W / 2, H / 2);
      x.rotate(-0.12);
      x.font = "800 " + fs + "px Rubik, system-ui, sans-serif";
      const w = x.measureText(text).width + fs * 0.8, h = fs * 1.4;
      x.fillStyle = "#000";
      x.fillRect(-w / 2 + fs * 0.1, -h / 2 + fs * 0.1, w, h);
      x.fillStyle = "#FF6B57";
      x.fillRect(-w / 2, -h / 2, w, h);
      x.fillStyle = "#000";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text, 0, fs * 0.06);
      x.restore();
    }
  }

  S.Game = Game;
})();
