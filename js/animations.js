(function () {
  "use strict";

  // shared background loop; pauses when hidden or motion is off
  class BackgroundLoop {
    constructor(draw, fps) {
      this.draw = draw;
      this.interval = 1000 / fps;
      this.lastFrame = 0;
      this.rafId = 0;
      this.running = false;
      this.tick = this.tick.bind(this);
      this.sync = this.sync.bind(this);

      document.addEventListener("visibilitychange", this.sync);
      window.addEventListener("motionchange", this.sync);

      if (typeof MutationObserver !== "undefined" && document.body) {
        this.observer = new MutationObserver(this.sync);
        this.observer.observe(document.body, {
          attributes: true,
          attributeFilter: ["class"]
        });
      }
    }

    canRun() {
      if (!document.body) return false;
      return !document.hidden
        && !document.documentElement.matches(".reduced-motion, .motion-off");
    }

    sync() {
      if (this.canRun()) this.start();
      else this.stop();
    }

    start() {
      if (this.running || !this.canRun()) return;
      this.running = true;
      this.lastFrame = 0;
      this.rafId = requestAnimationFrame(this.tick);
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    tick(timestamp) {
      if (!this.running) return;
      if (!this.canRun()) {
        this.stop();
        return;
      }

      this.rafId = requestAnimationFrame(this.tick);
      const delta = timestamp - this.lastFrame;
      if (delta < this.interval) return;
      this.lastFrame = timestamp - (delta % this.interval);

      try {
        this.draw();
      } catch (error) {
        console.error("[animations] Background render failed:", error);
        this.stop();
      }
    }
  }

  window.BgLoop = BackgroundLoop;

  const BACKGROUNDS = [
    { id: "eyes", src: "js/bg/eyes.js" },
    { id: "astolfo", src: "js/bg/astolfo.js" },
    { id: "constellation", src: "js/bg/constellation.js" },
    { id: "rain", src: "js/bg/rain.js" }
  ];

  let started = false;

  function pickBackground() {
    // optional preview override: ?bg=eyes|astolfo|constellation|rain
    try {
      const requested = new URLSearchParams(window.location.search).get("bg");
      if (requested) {
        const match = BACKGROUNDS.find((bg) => bg.id === requested.toLowerCase());
        if (match) return match;
      }
    } catch (e) {}

    return BACKGROUNDS[Math.floor(Math.random() * BACKGROUNDS.length)];
  }

  function loadBackground() {
    if (document.documentElement.matches(".reduced-motion, .motion-off")) {
      console.log("[animations] Motion disabled by preference. Background animations disabled.");
      return;
    }
    if (started) return;
    started = true;

    const selectedBg = pickBackground();

    console.log(`[animations] Loading background: ${selectedBg.id} (${selectedBg.src})`);

    const script = document.createElement("script");

    script.src = selectedBg.src;

    script.async = true;

    script.onerror = () => {
      console.warn(`[animations] Failed to load background: ${selectedBg.src}`);
      started = false;
    };

    document.body.appendChild(script);
  }

  function scheduleBackground() {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(loadBackground, { timeout: 1200 });
    } else {
      window.setTimeout(loadBackground, 200);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleBackground);
  } else {
    scheduleBackground();
  }

  window.addEventListener("motionchange", () => {
    if (!document.documentElement.matches(".reduced-motion, .motion-off")) {
      loadBackground();
    }
  });
})();
