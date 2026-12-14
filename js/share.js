/* MemoryLeak Games shared helper: the "Share score" button, version 1.
   Master copy: site/brand/share.js. Copied into each game's js/ folder and never loaded from /brand/ at run time, so
   change every copy together (python tools/check_copies.py in the site folder lists them).

   MLShare(button, getText): a click opens the phone's share sheet, or copies the text everywhere else. The button's own
   label says what happened ("Copied!") and then changes back. getText() returns the words plus the game's address. */
(function () {
  "use strict";
  window.MLShare = function (btn, getText) {
    const label = btn.textContent;
    let timer = 0;
    function say(t) {
      btn.textContent = t;
      clearTimeout(timer);
      timer = setTimeout(function () { btn.textContent = label; }, 2500);
    }
    function oldCopy(text) {
      const t = document.createElement("textarea");
      t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      t.remove(); btn.focus({ preventScroll: true });
      say(ok ? "Copied!" : "Couldn't copy");
    }
    function copy(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { say("Copied!"); }, function () { oldCopy(text); });
      } else oldCopy(text);
    }
    btn.setAttribute("aria-live", "polite");
    btn.addEventListener("click", function () {
      const text = getText();
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        navigator.share({ text: text }).catch(function (e) { if (!e || e.name !== "AbortError") copy(text); });
      } else copy(text);
    });
  };
})();
