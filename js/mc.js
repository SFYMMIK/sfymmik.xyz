"use strict";

const MC_UUID = "a7ef912181ed4291b4d6cfc1105bcb5a";
const MC_CACHE_KEY = "sfymmik.mcProfile.v1";
const MC_CACHE_TTL = 24 * 60 * 60 * 1000;
const SKINVIEW3D_URL = "https://cdn.jsdelivr.net/npm/skinview3d@3.4.2/bundles/skinview3d.bundle.js";

let skinviewPromise = null;

function loadSkinview() {
  if (typeof window.skinview3d !== "undefined") return Promise.resolve();
  if (skinviewPromise) return skinviewPromise;
  skinviewPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SKINVIEW3D_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      skinviewPromise = null;
      script.remove();
      reject(new Error("Failed to load skinview3d"));
    };
    document.head.appendChild(script);
  });
  return skinviewPromise;
}

function forceHttps(url) {
  return typeof url === "string" ? url.replace(/^http:\/\//i, "https://") : null;
}

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function validProfile(profile) {
  return !!profile && typeof profile.name === "string" && typeof profile.skinUrl === "string" && /^https:\/\//.test(profile.skinUrl);
}

function readProfileCache() {
  try {
    const cached = JSON.parse(window.localStorage.getItem(MC_CACHE_KEY));
    if (!cached || !Number.isFinite(cached.ts) || !validProfile(cached.profile)) return null;
    return cached;
  } catch (e) {
    return null;
  }
}

function writeProfileCache(profile) {
  try {
    window.localStorage.setItem(MC_CACHE_KEY, JSON.stringify({ ts: Date.now(), profile }));
  } catch (e) {}
}

async function fetchProfile() {
  let primaryError;

  try {
    const data = await fetchJson(`https://api.minetools.eu/profile/${MC_UUID}`);
    const decoded = data?.decoded;
    const profile = {
      name: decoded?.profileName || "SfymmiK",
      skinUrl: forceHttps(decoded?.textures?.SKIN?.url),
      capeUrl: forceHttps(decoded?.textures?.CAPE?.url)
    };
    if (validProfile(profile)) return profile;
    primaryError = new Error("Incomplete profile from Minetools");
  } catch (err) {
    primaryError = err;
  }

  try {
    const data = await fetchJson(`https://playerdb.co/api/player/minecraft/${MC_UUID}`);
    const player = data?.data?.player;
    const profile = {
      name: player?.username || "SfymmiK",
      skinUrl: forceHttps(player?.skin_texture),
      capeUrl: forceHttps(player?.cape_texture)
    };
    if (validProfile(profile)) return profile;
  } catch (err) {
    throw primaryError || err;
  }

  throw primaryError || new Error("Invalid profile data");
}

async function resolveProfile() {
  const cached = readProfileCache();
  if (cached && Date.now() - cached.ts < MC_CACHE_TTL) return cached.profile;

  try {
    const profile = await fetchProfile();
    writeProfileCache(profile);
    return profile;
  } catch (err) {
    if (cached) return cached.profile;
    throw err;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const mcNicknameEl = document.getElementById("mc-nickname");
  const mcViewerContainer = document.getElementById("mc-3d-viewer");
  const cardItem = document.getElementById("game-mc");
  if (!mcNicknameEl || !mcViewerContainer || !cardItem) return;

  let viewer = null;
  let loading = false;
  let loaded = false;

  function prefersReducedMotion() {
    return document.documentElement.matches(".reduced-motion, .motion-off");
  }

  function syncPlayback() {
    if (!viewer || viewer.disposed) return;
    const active = cardItem.classList.contains("active") && !document.hidden;
    const still = prefersReducedMotion();

    if (still) {
      viewer.animation = null;
      viewer.autoRotate = false;
      viewer.renderPaused = true;
      if (active) viewer.render();
    } else if (active) {
      if (!viewer.animation) viewer.animation = new window.skinview3d.WalkingAnimation();
      viewer.autoRotate = true;
      viewer.renderPaused = false;
    } else {
      viewer.autoRotate = false;
      viewer.renderPaused = true;
    }
  }

  async function loadViewer() {
    if (loading || loaded) return;
    loading = true;
    mcViewerContainer.dataset.state = "loading";
    mcViewerContainer.textContent = "Loading skin…";

    let pendingViewer = null;
    try {
      const [profile] = await Promise.all([resolveProfile(), loadSkinview()]);
      mcNicknameEl.textContent = profile.name;

      const width = Math.max(1, Math.round(mcViewerContainer.clientWidth || 300));
      const height = Math.max(1, Math.round(mcViewerContainer.clientHeight || 300));
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");

      pendingViewer = new window.skinview3d.SkinViewer({
        canvas,
        width,
        height,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        renderPaused: true
      });

      mcViewerContainer.textContent = "";
      mcViewerContainer.appendChild(canvas);
      await pendingViewer.loadSkin(profile.skinUrl);

      if (profile.capeUrl) {
        Promise.resolve(pendingViewer.loadCape(profile.capeUrl)).catch(() => {});
      }

      viewer = pendingViewer;
      pendingViewer = null;
      loaded = true;
      mcViewerContainer.dataset.state = "ready";
      viewer.render();

      const resizeObserver = new ResizeObserver((entries) => {
        if (!viewer || viewer.disposed) return;
        const rect = entries[0].contentRect;
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (w > 0 && h > 0) viewer.setSize(w, h);
      });
      resizeObserver.observe(mcViewerContainer);
      syncPlayback();
    } catch (err) {
      if (pendingViewer && !pendingViewer.disposed) pendingViewer.dispose();
      viewer = null;
      console.warn("[Minecraft] Failed to load skin:", err);
      loaded = false;
      mcNicknameEl.textContent = "Couldn't load skin";
      mcViewerContainer.dataset.state = "error";
      mcViewerContainer.textContent = "Close and reopen to retry";
    } finally {
      loading = false;
    }
  }

  document.addEventListener("gamecard:open", (e) => {
    if (e.target !== cardItem) return;
    if (loaded) syncPlayback();
    else loadViewer();
  });

  document.addEventListener("gamecard:close", (e) => {
    if (e.target === cardItem) syncPlayback();
  });

  document.addEventListener("visibilitychange", syncPlayback);
  window.addEventListener("motionchange", syncPlayback);
});
