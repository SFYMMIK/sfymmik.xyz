(function () {
  "use strict";


  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof window.BgLoop !== "function") return;
  canvas.dataset.bg = "rain";

  const CFG = {
    fps: 30,
    maxDpr: 2,
    columnWidth: 28,
    rowHeight: 22,
    activeChance: 0.7,
    accentChance: 0.24,
    minSpeed: 0.11,
    maxSpeed: 0.28,
    minTrail: 7,
    maxTrail: 16
  };

  const GLYPHS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ<>[]{}/\\|=+-*#%&".split("");

  const PALE = "rgb(190, 184, 194)";
  const PINK = "rgb(255, 127, 182)";
  const PINK_LIGHT = "rgb(255, 194, 221)";

  let width = 0;
  let height = 0;
  let rows = 0;
  let columns = [];

  let hasPointer = false;
  let ptrX = 0;
  let touchTimer = 0;

  function cellSeed(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0);
  }

  function makeColumn(index) {
    return {
      index,
      x: index * CFG.columnWidth + CFG.columnWidth * 0.5,
      y: Math.random() * (rows + 16) - 12,
      speed: CFG.minSpeed + Math.random() * (CFG.maxSpeed - CFG.minSpeed),
      trail: Math.floor(CFG.minTrail + Math.random() * (CFG.maxTrail - CFG.minTrail + 1)),
      active: Math.random() < CFG.activeChance,
      accent: Math.random() < CFG.accentChance,
      strength: 0.66 + Math.random() * 0.26,
      seed: Math.floor(Math.random() * 100000)
    };
  }

  function resetColumn(col) {
    col.y = -Math.random() * col.trail - 1;
    col.speed = CFG.minSpeed + Math.random() * (CFG.maxSpeed - CFG.minSpeed);
    col.trail = Math.floor(CFG.minTrail + Math.random() * (CFG.maxTrail - CFG.minTrail + 1));
    col.accent = Math.random() < CFG.accentChance;
    col.strength = 0.66 + Math.random() * 0.26;
    col.seed = (col.seed + 7919) % 1000000;
  }

  function initColumns() {
    rows = Math.ceil(height / CFG.rowHeight) + 1;
    const count = Math.ceil(width / CFG.columnWidth);
    columns = [];
    for (let i = 0; i < count; i++) columns.push(makeColumn(i));
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, CFG.maxDpr);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '700 14px "Consolas", "Lucida Console", "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    initColumns();
  }

  function draw() {
    if (!width || !height) return;

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (!col.active) continue;

      col.y += col.speed;
      const headRow = Math.floor(col.y);

      if (headRow - col.trail > rows) {
        resetColumn(col);
        continue;
      }

      const pointerGlow = hasPointer
        ? Math.exp(-((col.x - ptrX) ** 2) / (2 * 140 * 140))
        : 0;
      const boost = 1 + pointerGlow * 0.85;

      const firstRow = Math.max(0, headRow - col.trail + 1);
      const lastRow = Math.min(rows - 1, headRow);

      for (let row = firstRow; row <= lastRow; row++) {
        const age = headRow - row;
        const fade = Math.pow(1 - age / col.trail, 1.65) * col.strength * boost;
        const glyph = GLYPHS[cellSeed(col.index + 3, row + 7, col.seed) % GLYPHS.length];

        ctx.globalAlpha = Math.min(0.78, fade);
        if (age === 0) ctx.fillStyle = col.accent ? PINK_LIGHT : PINK;
        else ctx.fillStyle = col.accent ? PINK : PALE;

        ctx.fillText(glyph, col.x, row * CFG.rowHeight + CFG.rowHeight * 0.5);
      }
    }

    ctx.globalAlpha = 1;
  }

  function setPointer(x) {
    hasPointer = true;
    ptrX = x;
  }

  function scheduleTouchRelease() {
    clearTimeout(touchTimer);
    touchTimer = setTimeout(() => {
      hasPointer = false;
    }, 1400);
  }

  function onPointerMove(e) {
    setPointer(e.clientX);
    if (e.pointerType === "touch") scheduleTouchRelease();
  }

  function onPointerDown(e) {
    setPointer(e.clientX);
    if (e.pointerType === "touch") scheduleTouchRelease();
  }

  function onPointerUp(e) {
    if (e.pointerType === "touch") scheduleTouchRelease();
  }

  function releasePointer() {
    hasPointer = false;
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeCanvas();
      draw();
    }, 120);
  });

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });
  window.addEventListener("blur", releasePointer);
  document.addEventListener("mouseleave", releasePointer);
  document.documentElement.addEventListener("pointerleave", releasePointer);
  document.documentElement.addEventListener("mouseleave", releasePointer);

  resizeCanvas();
  draw();
  const loop = new window.BgLoop(draw, CFG.fps);
  loop.start();
})();
