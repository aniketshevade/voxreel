// Bootstraps lottie-web for any <div class="lottie-mount" data-lottie-src=...>
// in the document. Compose-time inlines lottie-web into the page (UMD) and
// then runs this script after DOMContentLoaded.
//
// Each mount accepts:
//   data-lottie-src: relative path to the .json (required)
//   data-loop:       "true" | "false" (default: "true")
//   data-autoplay:   "true" | "false" (default: "true")
(function () {
  function init() {
    if (typeof window.lottie === "undefined") {
      console.warn("[lottie-init] lottie-web not loaded");
      return;
    }
    var mounts = document.querySelectorAll(".lottie-mount[data-lottie-src]");
    mounts.forEach(function (el) {
      var src = el.getAttribute("data-lottie-src");
      var loop = el.getAttribute("data-loop") !== "false";
      var autoplay = el.getAttribute("data-autoplay") !== "false";
      try {
        var anim = window.lottie.loadAnimation({
          container: el,
          renderer: "svg",
          loop: loop,
          autoplay: autoplay,
          path: src,
        });
        el._lottieInstance = anim;
      } catch (err) {
        console.warn("[lottie-init] failed to load " + src, err);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
