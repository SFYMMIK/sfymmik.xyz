(function () {
  "use strict";

  // ASCII eyes backdrop, adapted for sfymmik.xyz.

  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.dataset.bg = "eyes";

  const TAU = Math.PI * 2;

  const CFG = {
    contentWidth: 720,
    contentGap: 18,
    edgePad: 16,
    minEyeRx: 46,
    maxEyeRx: 72,
    cellW: 7,
    cellH: 9,
    maxDpr: 2,
    fps: 30
  };

  const GLYPH_RIM = ["=", "-", "_", "/", "\\", "^", "~", "+", "*"];
  const GLYPH_SCLERA = [".", ",", ":", ";", "-", "~", "x", "i", "0", "1"];
  const GLYPH_LIMBAL = ["@", "#", "8", "0", "X", "M", "W", "%", "&"];
  const GLYPH_IRIS = ["6", "9", "0", "O", "Q", "X", "K", "M", "W", "H", "A", "V", "Z", "%", "$", "&", "#"];
  const GLYPH_PUPIL = ["0", ".", ":", "x"];
  const GLYPH_GLINT = ["*", "+", "@", "1", "0", "#"];

  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

  const PINK = [255, 127, 182];
  const PINK_LIGHT = [255, 194, 221];
  const ROSE = [232, 214, 226];

  const EYE_THEME = {
    lash: rgba(PINK, 0.52),
    rimInner: rgba([255, 218, 235], 0.86),
    rimOuter: rgba(PINK, 0.84),
    sclera: rgba(ROSE, 0.38),
    vein: rgba(PINK, 0.52),
    limbal: rgba([255, 158, 202], 0.92),
    irisLo: rgba([238, 98, 162], 0.74),
    irisHi: rgba(PINK_LIGHT, 0.90),
    pupil: rgba([124, 42, 86], 0.62),
    glint: rgba([255, 246, 250], 0.96)
  };

  const eyes = [];

  let width = 0;
  let height = 0;
  let tickCount = 0;
  let hasPointer = false;
  let ptrX = 0;
  let ptrY = 0;
  let touchTimer = 0;

  function cellSeed(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0);
  }

  function hash01(a, b, c) {
    return cellSeed(a, b, c) / 4294967296;
  }

  function pickGlyph(pool, a, b, c) {
    return pool[cellSeed(a, b, c) % pool.length];
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function buildEyes() {
    eyes.length = 0;
    if (!width || !height) return;

    const half = width * 0.5;
    const contentHalf = Math.min(width, CFG.contentWidth) * 0.5;
    const sideSpace = half - contentHalf - CFG.contentGap;
    if (sideSpace < 104) return;

    const cols = sideSpace >= 420 ? 2 : 1;
    const rows = clamp(Math.round(height / 145), 3, 6);
    const cellWidth = sideSpace / cols;
    const rowHeight = height / rows;

    const maxRx = Math.min(CFG.maxEyeRx, (cellWidth - CFG.edgePad * 2) * 0.5);
    if (maxRx < 22) return;
    const minRx = Math.min(CFG.minEyeRx, maxRx * 0.8);
    const skipChance = cols > 1 ? 0.22 : 0.14;

    let id = 1;

    for (let side = 0; side < 2; side++) {
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < rows; row++) {
          const s1 = hash01(col + 11, row + 29, side * 7 + 7);
          const s2 = hash01(col + 43, row + 17, side * 11 + 19);
          const s3 = hash01(col + 71, row + 53, side * 13 + 31);
          const s4 = hash01(col + 97, row + 61, side * 17 + 47);
          const s5 = hash01(col + 53, row + 71, side + 83);
          const s6 = hash01(col + 89, row + 47, side + 101);

          if (s4 < skipChance) continue;

          const rx = Math.round(minRx + s1 * (maxRx - minRx));
          const ry = Math.round(rx * (0.38 + s2 * 0.07));

          const localMinX = CFG.edgePad + rx;
          const localMaxX = sideSpace - CFG.edgePad - rx;
          const localCenter = (col + 0.5) * cellWidth + (s3 - 0.5) * cellWidth * 0.32;
          const localX = localMaxX >= localMinX
            ? clamp(localCenter, localMinX, localMaxX)
            : cellWidth * (col + 0.5);

          const cx = side === 0 ? localX : width - localX;
          const rawCy = (row + 0.5) * rowHeight + (s2 - 0.5) * rowHeight * 0.3;
          const cy = clamp(rawCy, ry * 1.45 + 8, height - ry * 1.3 - 8);

          let overlaps = false;
          for (let i = 0; i < eyes.length; i++) {
            const other = eyes[i];
            const nx = (cx - other.cx) / (rx + other.rx + 18);
            const ny = (cy - other.cy) / (ry + other.ry + 22);
            if (nx * nx + ny * ny < 1) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) continue;

          eyes.push({
            id: id++,
            cx,
            cy,
            rx,
            ry,
            lookX: 0,
            lookY: 0,
            lerp: 0.22 + s2 * 0.14,
            phase: s3 * TAU,
            idleSpeed: 0.018 + s4 * 0.02,
            blinkVal: 0,
            blinkDir: 0,
            nextBlink: 60 + Math.floor(s6 * 180),
            intensity: 0.7 + s5 * 0.16,
            tilt: (s2 - 0.5) * 0.14
          });
        }
      }
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, CFG.maxDpr);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildEyes();
    draw();
  }

  function isReducedMotion() {
    const root = document.documentElement;
    return root.classList.contains("reduced-motion") && !root.classList.contains("force-motion");
  }

  function updateEye(eye, reduced) {
    let tx = 0;
    let ty = 0;

    if (hasPointer) {
      const dx = ptrX - eye.cx;
      const dy = ptrY - eye.cy;
      const dist = Math.hypot(dx, dy);
      const scale = Math.max(dist, Math.max(eye.rx * 1.15, 75));
      tx = dx / scale;
      ty = dy / scale;
    } else if (!reduced) {
      const t = tickCount * eye.idleSpeed + eye.phase;
      tx = Math.sin(t) * 0.42;
      ty = Math.cos(t * 0.78) * 0.24;
    }

    eye.lookX += (tx - eye.lookX) * eye.lerp;
    eye.lookY += (ty - eye.lookY) * eye.lerp;

    if (reduced) {
      eye.blinkVal = 0;
      eye.blinkDir = 0;
      return;
    }

    if (eye.blinkDir === 0 && tickCount >= eye.nextBlink) {
      eye.blinkDir = 1;
    } else if (eye.blinkDir === 1) {
      eye.blinkVal += 0.42;
      if (eye.blinkVal >= 1) {
        eye.blinkVal = 1;
        eye.blinkDir = -1;
      }
    } else if (eye.blinkDir === -1) {
      eye.blinkVal -= 0.30;
      if (eye.blinkVal <= 0) {
        eye.blinkVal = 0;
        eye.blinkDir = 0;
        eye.nextBlink = tickCount + 75 + Math.floor(Math.random() * 165);
      }
    }
  }

  function drawEye(eye, reduced, shimmerSlot) {
    updateEye(eye, reduced);

    const { cx, cy, rx, ry } = eye;
    const theme = EYE_THEME;
    const openFactor = Math.max(0.06, 1 - eye.blinkVal * 0.92);
    const activeRy = ry * openFactor;

    const irisR = Math.min(rx * 0.33, ry * 0.84);
    const pupilR = irisR * 0.43;

    const maxDx = rx * 0.46;
    const maxDy = ry * 0.38 * openFactor;
    let dxLook = eye.lookX * maxDx;
    let dyLook = eye.lookY * maxDy;
    const normGaze = (dxLook / maxDx) ** 2 + (dyLook / Math.max(maxDy, 1)) ** 2;
    if (normGaze > 1) {
      const s = 1 / Math.sqrt(normGaze);
      dxLook *= s;
      dyLook *= s;
    }
    const irisX = cx + dxLook;
    const irisY = cy + dyLook;

    const breathe = reduced ? 1 : 0.94 + 0.06 * Math.sin(tickCount * 0.025 + eye.phase);
    ctx.globalAlpha = eye.intensity * breathe;

    const cellW = CFG.cellW;
    const cellH = CFG.cellH;
    const minCol = Math.max(0, Math.floor((cx - rx * 1.1) / cellW));
    const maxCol = Math.min(Math.ceil(width / cellW), Math.ceil((cx + rx * 1.1) / cellW));
    const minRow = Math.max(0, Math.floor((cy - ry * 1.38) / cellH));
    const maxRow = Math.min(Math.ceil(height / cellH), Math.ceil((cy + ry * 1.25) / cellH));

    for (let row = minRow; row <= maxRow; row++) {
      const y = row * cellH + cellH * 0.5;

      for (let col = minCol; col <= maxCol; col++) {
        const x = col * cellW + cellW * 0.5;
        const dx = x - cx;
        const nx = dx / rx;
        const absNx = Math.abs(nx);
        if (absNx > 1.06) continue;

        const rowNoise = !reduced && ((col * 17 + row * 31 + eye.id * 13 + shimmerSlot) % 109 === 0);
        const glyphSeed = rowNoise ? shimmerSlot : eye.id;

        const lidCurve = absNx < 1 ? Math.pow(1 - nx * nx, 1.28) : 0;
        const halfOpen = activeRy * lidCurve;
        const dy = y - cy - dx * eye.tilt;
        const distFromLid = Math.abs(Math.abs(dy) - halfOpen);

        if (rx >= 52 && absNx >= 0.12 && absNx <= 0.88 && dy < -halfOpen && dy > -halfOpen - cellH * 1.3) {
          if ((col + eye.id) % 2 === 0 && cellSeed(col, row, eye.id) % 5 < 3) {
            ctx.fillStyle = theme.lash;
            ctx.fillText(nx < 0 ? "\\" : "/", x, y);
          }
          continue;
        }

        if (absNx >= 1 || Math.abs(dy) > halfOpen + cellH * 0.5) continue;

        if (distFromLid <= cellH * 0.55) {
          const rimGlyph = absNx > 0.72
            ? (nx * dy > 0 ? "/" : "\\")
            : pickGlyph(GLYPH_RIM, col, row, glyphSeed);
          ctx.fillStyle = distFromLid <= cellH * 0.28 ? theme.rimInner : theme.rimOuter;
          ctx.fillText(rimGlyph, x, y);
          continue;
        }

        const ix = x - irisX;
        const iy = y - irisY;
        const iDist = Math.hypot(ix, iy);

        const gx = ix + irisR * 0.22;
        const gy = iy + irisR * 0.22;
        if (Math.hypot(gx, gy) <= Math.max(4, pupilR * 0.52)) {
          ctx.fillStyle = theme.glint;
          ctx.fillText(pickGlyph(GLYPH_GLINT, col, row, glyphSeed), x, y);
          continue;
        }

        if (iDist <= pupilR) {
          if (iDist > pupilR * 0.55 && cellSeed(col, row, eye.id + 5) % 2 === 0) {
            ctx.fillStyle = theme.pupil;
            ctx.fillText(pickGlyph(GLYPH_PUPIL, col, row, eye.id), x, y);
          }
          continue;
        }

        if (iDist <= irisR) {
          const angle = Math.atan2(iy, ix);
          const radial = 0.5 + 0.5 * Math.sin(angle * 10 + iDist * 0.2);
          const ratio = (iDist - pupilR) / Math.max(irisR - pupilR, 1);

          if (ratio > 0.78) {
            ctx.fillStyle = theme.limbal;
            ctx.fillText(pickGlyph(GLYPH_LIMBAL, col, row, glyphSeed), x, y);
          } else {
            ctx.fillStyle = radial > 0.65 ? theme.irisHi : theme.irisLo;
            ctx.fillText(pickGlyph(GLYPH_IRIS, col, row, glyphSeed === eye.id ? eye.id + 3 : glyphSeed), x, y);
          }
          continue;
        }

        if (cellSeed(col, row, eye.id + 17) % 4 !== 0) {
          const vein = absNx > 0.55 && ((row + col) % 3 === 0);
          ctx.fillStyle = vein ? theme.vein : theme.sclera;
          ctx.fillText(pickGlyph(GLYPH_SCLERA, col, row, glyphSeed === eye.id ? eye.id + 9 : glyphSeed), x, y);
        }
      }
    }
  }

  function draw() {
    if (!width || !height) return;

    tickCount++;
    ctx.clearRect(0, 0, width, height);

    const reduced = isReducedMotion();
    const shimmerSlot = reduced ? 1 : Math.floor(tickCount / 4);

    ctx.font = '700 9.5px "Consolas", "Lucida Console", "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < eyes.length; i++) {
      drawEye(eyes[i], reduced, shimmerSlot);
    }
    ctx.globalAlpha = 1;

    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < eyes.length; i++) {
      sumX += eyes[i].lookX;
      sumY += eyes[i].lookY;
    }
    const count = eyes.length || 1;
    canvas.dataset.gaze = `${eyes.length}:${hasPointer ? 1 : 0}:${Math.round(ptrX)},${Math.round(ptrY)}:${(sumX / count).toFixed(2)},${(sumY / count).toFixed(2)}`;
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

  function releasePointer() {
    if (!hasPointer) return;
    hasPointer = false;
  }

  function onTouchEnd(e) {
    if (e.pointerType === "touch") scheduleTouchRelease();
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onTouchEnd, { passive: true });
  window.addEventListener("pointercancel", onTouchEnd, { passive: true });
  window.addEventListener("blur", releasePointer);
  document.addEventListener("mouseleave", releasePointer);
  document.documentElement.addEventListener("pointerleave", releasePointer);
  document.documentElement.addEventListener("mouseleave", releasePointer);

  if (typeof window.BgLoop !== "function") return;

  resize();
  const loop = new window.BgLoop(draw, CFG.fps);
  loop.start();
})();
