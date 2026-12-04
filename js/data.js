// Game content: the subscriptions, the cancel-flow copy and pixel art.
// Sprites are 8x8 grids of letters ("k" black, "w" white, "." transparent), drawn once per scale into
// small canvases and then copied, always at whole-number scales so the pixels stay crisp.
(function () {
  "use strict";

  const S = (window.SubSnake = window.SubSnake || {});

  S.ACCENT = { sunny: "#FFC845", sky: "#3DA5F4", coral: "#FF6B57", grape: "#7A5CFF", glow: "#80FF84" };
  S.LCD = { bg: "#A8C66C", dot: "#9CBA61", dark: "#2B3A1E", mid: "#5E7A3A" };

  // Invented subscriptions. price = dollars a month; colour = studio accent; icon = key in ICONS.
  S.SUBS = [
    { name: "Cloud Storage Plus+", price: 2, color: "sky", icon: "cloud" },
    { name: "Smart Fridge Firmware Plus", price: 3, color: "glow", icon: "fridge" },
    { name: "Houseplant Insurance", price: 3, color: "glow", icon: "plant" },
    { name: "The Password Manager for your Password Manager", price: 4, color: "sunny", icon: "key" },
    { name: "A Newsletter About Newsletters", price: 4, color: "coral", icon: "letter" },
    { name: "Gem Pass (for a game you deleted)", price: 5, color: "grape", icon: "gem" },
    { name: "Sock of the Month", price: 6, color: "coral", icon: "sock" },
    { name: "Ad-Free Plus (now with ads)", price: 6, color: "sunny", icon: "noads" },
    { name: "Learn Italian (Day 1, again)", price: 7, color: "glow", icon: "chat" },
    { name: "Mindful Minutes (never opened)", price: 8, color: "grape", icon: "lotus" },
    { name: "Yet Another Streaming Service", price: 10, color: "coral", icon: "play" },
    { name: "Mystery Snack Box", price: 11, color: "sunny", icon: "mystery" },
    { name: "Meal Kit You Forgot to Skip", price: 12, color: "glow", icon: "mealkit" },
    { name: "Premium Premium", price: 15, color: "grape", icon: "crown" },
    { name: "The Gym You Never Go To", price: 25, color: "sky", icon: "dumbbell" },
  ];

  // Cancel-flow copy. "sure" always comes first; the rest are picked at random.
  S.STEPS = {
    sure: { title: "Are you sure?", text: "You'll lose all your perks. You have perks. Probably." },
    deal: { title: "Wait! How about 50% off?", text: "Stay and pay half for the next 3 months." },
    hold: { title: "Please hold for retention", text: "Your call is important to us. Please continue to hold." },
    survey: { title: "Help us improve", text: "Why are you leaving?" },
    link: { title: "We'll miss you", text: "Think of everything you'd be giving up." },
  };
  S.REASONS = [
    "I forgot I had this", "My cat cancelled it", "Money is a construct", "I'm moving to the woods",
    "I thought it was free", "Too many perks", "My horoscope said so", "I have 11 of these",
  ];

  const ICONS = {
    cloud: ["........", "..kkk...", ".kwwwkk.", "kwwwwwwk", "kwwwwwwk", ".kkkkkk.", "........", "........"],
    fridge: [".kkkkkk.", ".kwwwwk.", ".kwkwwk.", ".kkkkkk.", ".kwkwwk.", ".kwkwwk.", ".kwwwwk.", ".kkkkkk."],
    plant: ["..k..k..", ".kwk.kwk", "..kwkwk.", "....k...", ".kkkkkk.", "..kwwk..", "..kwwk..", "...kk..."],
    key: ["........", ".kkk....", "kwwwk...", "kw.wkkkk", "kwwwk.kk", ".kkk..k.", "........", "........"],
    letter: ["........", "kkkkkkkk", "kkwwwwkk", "kwkwwkwk", "kwwkkwwk", "kwwwwwwk", "kkkkkkkk", "........"],
    gem: ["........", ".kkkkkk.", "kwwkwwwk", ".kwkwwk.", "..kwwk..", "...kk...", "........", "........"],
    sock: ["..kkkk..", "..kwwk..", "..kkkk..", "..kwwk..", "..kwwk..", "kkkwwk..", "kwwwwk..", "kkkkkk.."],
    noads: ["..kkkk..", ".kk...k.", "k.kk...k", "k..kk..k", "k...kk.k", ".k...kk.", "..kkkk..", "........"],
    chat: ["........", "kkkkkkkk", "kwwwwwwk", "kwkwkwkk", "kwwwwwwk", "kkkkkkkk", ".kk.....", ".k......"],
    lotus: ["...kk...", "..kwwk..", "k.kwwk.k", "kwkwwkwk", ".kwwwwk.", "..kkkk..", "........", "........"],
    play: ["........", "..k.....", "..kk....", "..kkk...", "..kkkk..", "..kkk...", "..kk....", "..k....."],
    mystery: ["..kkkk..", ".kk..kk.", ".....kk.", "....kk..", "...kk...", "...kk...", "........", "...kk..."],
    mealkit: [".....kk.", "....kwk.", "kkkkkkkk", "kwwwwwwk", "kkkkkkkk", "kwwwwwwk", "kwwwwwwk", "kkkkkkkk"],
    crown: ["........", "k..kk..k", "kk.kk.kk", "kwkwwkwk", "kwwwwwwk", "kwwwwwwk", "kkkkkkkk", "........"],
    dumbbell: ["........", "kk....kk", "kk....kk", "kkkkkkkk", "kk....kk", "kk....kk", "........", "........"],
    cash: ["...k....", ".kkkkk..", "kk.k....", ".kkkk...", "...k.kk.", "kkkkkk..", "...k....", "........"],
  };
  S.ICONS = ICONS;

  const PAL = { k: "#000000", w: "#FFFFFF" };
  const cache = new Map();
  // A sprite as a canvas at whole-number scale s.
  S.sprite = function (name, s) {
    const key = name + "@" + s;
    let c = cache.get(key);
    if (c) return c;
    const grid = ICONS[name];
    c = document.createElement("canvas");
    c.width = grid[0].length * s;
    c.height = grid.length * s;
    const x = c.getContext("2d");
    grid.forEach((row, y) => {
      for (let i = 0; i < row.length; i++) {
        const col = PAL[row[i]];
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(i * s, y * s, s, s);
      }
    });
    cache.set(key, c);
    return c;
  };
})();
