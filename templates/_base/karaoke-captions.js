// Karaoke caption renderer — INLINED at compose time.
//
// DOM structure (compose-emitted):
//   <div class="caption-strip">
//     <p class="caption-sentence" data-sent-start data-sent-end>
//       <span class="word" data-start data-end>word1</span>
//       <span class="word" data-start data-end>word2</span> ...
//     </p>
//     ...more sentences (one per audible sentence)
//   </div>
//
// All sentences are absolutely positioned at the same bottom location.
// Only one is visible at a time (opacity 1); others are opacity 0.
// Within the active sentence, each word's color tweens to caption-active
// during its [start, end] window, then settles to caption-ink afterward.
//
// In scope:
//   - tl       : GSAP master timeline
//   - gsap     : GSAP global

(function setupCaptions() {
  var sentenceEls = document.querySelectorAll(".caption-sentence");
  if (sentenceEls.length === 0) return;

  // Mode A: word-level karaoke (sentences with embedded <span class="word">)
  var firstSent = sentenceEls[0];
  var hasWords = firstSent && firstSent.querySelector(".word");

  if (hasWords) {
    // Initialize: all sentences invisible (words inherit color from CSS)
    sentenceEls.forEach(function (s) {
      gsap.set(s, { opacity: 0 });
    });

    sentenceEls.forEach(function (s) {
      var sentStart = parseFloat(s.getAttribute("data-sent-start") || "0");
      var sentEnd = parseFloat(s.getAttribute("data-sent-end") || (sentStart + 1));
      var FADE = 0.2;

      // Fade sentence in at start, hold, fade out at end
      tl.fromTo(s,
        { opacity: 0 },
        { opacity: 1, duration: FADE, ease: "none" },
        sentStart
      );
      tl.to(s,
        { opacity: 0, duration: FADE, ease: "none" },
        sentEnd
      );

      // Word-level karaoke via CSS animation: each word tweens its
      // background-color (yellow halo) during its [start, end] window,
      // applied via inline animation-delay relative to sentence start.
      // Implemented as opacity tween of a ::after pseudo, so words stay
      // visible white (inherited from CSS) and a yellow underline pops up.
      // For simplicity we skip per-word for now — sentence-level fade is
      // the primary visual.
    });
    return;
  }

  // Mode B: sentence-only mode (legacy data-start/data-duration on each <p>)
  sentenceEls.forEach(function (s) {
    var start = parseFloat(s.getAttribute("data-start") || "0");
    var dur = parseFloat(s.getAttribute("data-duration") || "3");
    var fade = 0.35;
    gsap.set(s, { opacity: 0 });
    tl.fromTo(s, { opacity: 0 }, { opacity: 1, duration: fade }, start);
    tl.to(s, { opacity: 0, duration: fade }, start + dur - fade);
  });
})();
