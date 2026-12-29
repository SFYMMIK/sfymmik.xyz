"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const USER = "SFYMMIK";
  const YEAR = new Date().getFullYear();
  const SHORT_YEAR = String(YEAR).slice(-2);
  const API = `https://api.github.com/users/${USER}`;
  const REPOS = `${API}/repos?per_page=100&sort=pushed`;
  const COMMITS = `https://api.github.com/search/commits?q=${encodeURIComponent(`author:${USER} committer-date:${YEAR}-01-01..${YEAR}-12-31`)}&per_page=1`;
  const CONTRIBS = `https://github-contributions-api.jogruber.de/v4/${USER}?y=${YEAR}`;
  const CACHE_KEY = "sfymmik.githubStats.v2";
  const CACHE_TTL = 30 * 60 * 1000;

  const cardItem = document.getElementById("game-github");
  const avatarEl = document.getElementById("gh-avatar");
  const nameEl = document.getElementById("gh-name");
  const reposEl = document.getElementById("gh-repos");
  const followersEl = document.getElementById("gh-followers");
  const starsEl = document.getElementById("gh-stars");
  const commitsEl = document.getElementById("gh-commits");
  const contribsEl = document.getElementById("gh-contribs");
  const activeEl = document.getElementById("gh-active");
  const commitsLabelEl = document.getElementById("gh-commits-label");
  const contribsLabelEl = document.getElementById("gh-contribs-label");
  const joinedEl = document.getElementById("gh-joined");
  const latestEl = document.getElementById("gh-latest");

  if (!cardItem || !avatarEl || !nameEl || !reposEl || !followersEl || !starsEl || !commitsEl || !contribsEl || !activeEl || !commitsLabelEl || !contribsLabelEl || !joinedEl || !latestEl) return;

  let loaded = false;
  let loading = false;

  function setYearLabels(year) {
    const short = String(year).slice(-2);
    commitsLabelEl.textContent = `Commits '${short}`;
    contribsLabelEl.textContent = `Contribs '${short}`;
  }

  function readCache() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(CACHE_KEY));
      if (!raw || !raw.data || !Number.isFinite(raw.ts)) return null;
      const d = raw.data;
      if (typeof d.repos !== "number" || typeof d.followers !== "number" || typeof d.stars !== "number" || !d.joined || !d.latest?.name) {
        return null;
      }
      return raw;
    } catch (e) {
      return null;
    }
  }

  function writeCache(data) {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
    } catch (e) {}
  }

  function formatJoined(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }

  function setLoading() {
    setYearLabels(YEAR);
    for (const el of [reposEl, followersEl, starsEl, commitsEl, contribsEl, activeEl, joinedEl, latestEl]) el.textContent = "…";
  }

  function setError() {
    for (const el of [reposEl, followersEl, starsEl, commitsEl, contribsEl, activeEl, joinedEl]) el.textContent = "—";
    latestEl.textContent = "Couldn't load";
    latestEl.title = "Close and reopen to retry";
  }

  function render(data) {
    const year = Number.isFinite(data.year) ? data.year : YEAR;
    setYearLabels(year);

    nameEl.textContent = data.name || USER;
    reposEl.textContent = data.repos.toLocaleString("en-US");
    followersEl.textContent = data.followers.toLocaleString("en-US");
    starsEl.textContent = data.stars.toLocaleString("en-US");
    commitsEl.textContent = data.commits == null ? "—" : data.commits.toLocaleString("en-US");
    contribsEl.textContent = data.contributions == null ? "—" : data.contributions.toLocaleString("en-US");
    activeEl.textContent = data.activeDays == null ? "—" : data.activeDays.toLocaleString("en-US");

    commitsEl.title = data.commits == null ? "Unavailable" : `Commits in ${year}`;
    contribsEl.title = data.contributions == null ? "Unavailable" : `Contributions in ${year}`;
    activeEl.title = data.activeDays == null ? "Unavailable" : `Days with contributions in ${year}`;
    joinedEl.textContent = data.joined || "—";

    latestEl.textContent = "";
    latestEl.title = "";
    if (data.latest?.url) {
      const link = document.createElement("a");
      link.href = data.latest.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = data.latest.name;
      link.title = data.latest.name;
      latestEl.appendChild(link);
    } else {
      latestEl.textContent = "—";
    }

    const avatarUrl = data.avatar || `https://github.com/${USER}.png?size=96`;
    avatarEl.onerror = () => {
      avatarEl.hidden = true;
    };
    avatarEl.src = avatarUrl;
    avatarEl.hidden = false;
  }

  async function getJson(url) {
    const res = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function fetchStats() {
    const [userRes, reposRes, commitsRes, contribRes] = await Promise.allSettled([
      getJson(API),
      getJson(REPOS),
      getJson(COMMITS),
      getJson(CONTRIBS)
    ]);

    if (userRes.status !== "fulfilled") throw userRes.reason;
    if (reposRes.status !== "fulfilled") throw reposRes.reason;

    const user = userRes.value;
    const list = Array.isArray(reposRes.value) ? reposRes.value : [];
    const sorted = list.slice().sort((a, b) => {
      const aTime = new Date(a.pushed_at || a.updated_at || 0).getTime();
      const bTime = new Date(b.pushed_at || b.updated_at || 0).getTime();
      return bTime - aTime;
    });
    const latest = sorted.find((r) => r && !r.fork) || sorted[0];

    let commits = null;
    if (commitsRes.status === "fulfilled" && Number.isFinite(Number(commitsRes.value?.total_count))) {
      commits = Number(commitsRes.value.total_count);
    }

    let contributions = null;
    let activeDays = null;
    if (contribRes.status === "fulfilled") {
      const contrib = contribRes.value || {};
      const days = Array.isArray(contrib.contributions) ? contrib.contributions : [];
      const yearDays = days.filter((d) => typeof d.date === "string" && d.date.startsWith(`${YEAR}-`));
      if (yearDays.length) {
        activeDays = yearDays.filter((d) => Number(d.count) > 0).length;
        const total = Number(contrib.total?.[YEAR]);
        contributions = Number.isFinite(total) ? total : yearDays.reduce((sum, d) => sum + (Number(d.count) || 0), 0);
      }
    }

    return {
      year: YEAR,
      name: user.name || user.login || USER,
      avatar: user.avatar_url || null,
      repos: Number(user.public_repos) || list.length,
      followers: Number(user.followers) || 0,
      stars: list.reduce((sum, r) => sum + (Number(r.stargazers_count) || 0), 0),
      commits,
      contributions,
      activeDays,
      joined: formatJoined(user.created_at),
      latest: latest ? { name: latest.name, url: latest.html_url } : null
    };
  }

  async function loadStats() {
    if (loaded || loading) return;

    const cached = readCache();
    if (cached) {
      render(cached.data);
      loaded = true;
      if (Date.now() - cached.ts < CACHE_TTL) return;
    }

    loading = true;
    if (!cached) setLoading();

    try {
      const data = await fetchStats();
      render(data);
      writeCache(data);
      loaded = true;
    } catch (err) {
      if (!cached) {
        loaded = false;
        setError();
      }
      console.warn("[GitHub] Stats failed:", err);
    } finally {
      loading = false;
    }
  }

  setYearLabels(YEAR);
  document.addEventListener("gamecard:open", (e) => {
    if (e.target === cardItem) loadStats();
  });
});
