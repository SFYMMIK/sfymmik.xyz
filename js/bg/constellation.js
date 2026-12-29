(function () {
  "use strict";


  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof window.BgLoop !== "function") return;
  canvas.dataset.bg = "constellation";

  const TAU = Math.PI * 2;
  const CFG = {
    fps: 30,
    maxDpr: 2,
    minNodes: 20,
    maxNodes: 84,
    areaPerNode: 16000,
    linkDistance: 160,
    pointerDistance: 190,
    minSpeed: 0.12,
    maxSpeed: 0.32
  };

  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const PALE = [232, 226, 235];
  const PINK = [255, 127, 182];

  const PALE_DOT = rgba(PALE, 1);
  const PINK_DOT = rgba(PINK, 1);

  let width = 0;
  let height = 0;
  let time = 0;
  let nodes = [];

  let hasPointer = false;
  let ptrX = 0;
  let ptrY = 0;
  let touchTimer = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, CFG.maxDpr);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initNodes();
  }

  function initNodes() {
    const count = Math.max(
      CFG.minNodes,
      Math.min(CFG.maxNodes, Math.round((width * height) / CFG.areaPerNode))
    );

    nodes = [];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const speed = CFG.minSpeed + Math.random() * (CFG.maxSpeed - CFG.minSpeed);
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.1 + Math.random() * 1.2,
        phase: Math.random() * TAU,
        accent: Math.random() < 0.2
      });
    }
  }

  function draw() {
    if (!width || !height) return;

    time += 1;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < -8) n.x = width + 8;
      else if (n.x > width + 8) n.x = -8;
      if (n.y < -8) n.y = height + 8;
      else if (n.y > height + 8) n.y = -8;
    }

    const linkDist2 = CFG.linkDistance * CFG.linkDistance;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > linkDist2) continue;

        const alpha = (1 - Math.sqrt(d2) / CFG.linkDistance) * 0.26;
        ctx.strokeStyle = rgba(PALE, alpha.toFixed(3));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    if (hasPointer) {
      const pointerDist2 = CFG.pointerDistance * CFG.pointerDistance;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const dx = ptrX - n.x;
        const dy = ptrY - n.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > pointerDist2) continue;

        const alpha = (1 - Math.sqrt(d2) / CFG.pointerDistance) * 0.42;
        ctx.strokeStyle = rgba(PINK, alpha.toFixed(3));
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(ptrX, ptrY);
        ctx.stroke();
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.055 + n.phase);

      if (n.accent) {
        ctx.fillStyle = rgba(PINK, (0.10 + pulse * 0.10).toFixed(3));
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3.5, 0, TAU);
        ctx.fill();
      }

      ctx.globalAlpha = 0.68 + pulse * 0.22;
      ctx.fillStyle = n.accent ? PINK_DOT : PALE_DOT;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function setPointer(x, y) {
    hasPointer = true;
    ptrX = x;
    ptrY = y;
  }

  function scheduleTouchRelease() {
    clearTimeout(touchTimer);
    touchTimer = setTimeout(() => {
      hasPointer = false;
    }, 1400);
  }

  function onPointerMove(e) {
    setPointer(e.clientX, e.clientY);
    if (e.pointerType === "touch") scheduleTouchRelease();
  }

  function onPointerDown(e) {
    setPointer(e.clientX, e.clientY);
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
