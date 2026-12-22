/* ============================================================
   VIBEORA v2 — Themes, Animations, Player & Installable PWA
   ============================================================ */

const searchInput = document.getElementById("searchInput");
const searchForm = document.getElementById("searchForm");
const resultsContainer = document.getElementById("results");
const favoriteResults = document.getElementById("favoriteResults");
const recentResults = document.getElementById("recentResults");

const nowPlayingPanel = document.getElementById("nowPlayingPanel");
const nowPlayingTitle = document.getElementById("nowPlayingTitle");
const nowPlayingArtist = document.getElementById("nowPlayingArtist");
const nowPlayingCover = document.getElementById("nowPlayingCover");
const nowPlayingBackground = document.getElementById("nowPlayingBackground");
const upNextList = document.getElementById("upNextList");
const upNextCount = document.getElementById("upNextCount");

const playerArt = document.getElementById("playerArt");
const playerTitle = document.getElementById("playerTitle");
const playerArtist = document.getElementById("playerArtist");
const playerStatus = document.getElementById("playerStatus");
const miniFavBtn = document.getElementById("miniFavBtn");
const overlayFavBtn = document.getElementById("overlayFavBtn");
const favNavBadge = document.getElementById("favNavBadge");
const favoriteCountPill = document.getElementById("favoriteCountPill");
const recentCountPill = document.getElementById("recentCountPill");

const themePopover = document.getElementById("themePopover");
const themeStudioBtn = document.getElementById("themeStudioBtn");
const mobileSettingsBtn = document.getElementById("mobileSettingsBtn");
const themeModeControl = document.getElementById("themeModeControl");
const segmentedThumb = themeModeControl.querySelector(".segmented-thumb");
const motionToggle = document.getElementById("motionToggle");
const themeColorMeta = document.getElementById("themeColorMeta");
const topbar = document.getElementById("topbar");
const scrollProgress = document.getElementById("scrollProgress");
const toastStack = document.getElementById("toastStack");

// State
let songs = [];
let visibleSongs = [];
let activeQueue = [];
let currentIndex = -1;
let currentSong = null;
let currentFilter = "";
let isShuffle = false;
let isRepeat = false;
let isPlaying = false;
let player = null;
let playerReady = false;
let pendingVideoId = null;

const THEME_MODES = ["light", "dark", "system"];
const SURPRISE_QUERIES = [
    "Telugu melody hits 2025",
    "English indie chill songs",
    "Anirudh Ravichander hits",
    "Late night lo-fi vibes",
    "DSP Telugu hit songs",
    "Modern acoustic pop songs"
];

const FALLBACK_ART = "/icons/icon-192.png";

function readStorage(key, fallback = []) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        const parsed = JSON.parse(raw);
        return Array.isArray(fallback) ? (Array.isArray(parsed) ? parsed : fallback) : parsed;
    } catch {
        return fallback;
    }
}

let favorites = readStorage("vibeoraFavorites", []);
let history = readStorage("vibeoraHistory", []);

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================

function showToast(message, actionLabel, onAction) {
    const toast = document.createElement("div");
    toast.className = "toast";

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    if (actionLabel && typeof onAction === "function") {
        const btn = document.createElement("button");
        btn.className = "toast-action";
        btn.textContent = actionLabel;
        btn.addEventListener("click", () => {
            onAction();
            dismissToast(toast);
        });
        toast.appendChild(btn);
    }

    toastStack.appendChild(toast);

    while (toastStack.children.length > 3) {
        toastStack.firstElementChild.remove();
    }

    const timeout = actionLabel ? 7000 : 2800;
    setTimeout(() => dismissToast(toast), timeout);
}

function dismissToast(toast) {
    if (!toast || !toast.parentElement) return;
    toast.classList.add("out");
    setTimeout(() => toast.remove(), 260);
}

// ============================================================
// THEME STUDIO (Light / Dark / System + Accent Vibes + Motion)
// ============================================================

const systemDarkMQ = window.matchMedia("(prefers-color-scheme: dark)");

function getThemeMode() {
    return localStorage.getItem("vibeoraThemeMode") || "dark";
}

function resolveTheme(mode) {
    if (mode === "system") {
        return systemDarkMQ.matches ? "dark" : "light";
    }
    return mode === "light" ? "light" : "dark";
}

function applyTheme(mode, eventOrigin, silent = false) {
    const normalized = THEME_MODES.includes(mode) ? mode : "dark";
    const resolved = resolveTheme(normalized);
    const root = document.documentElement;

    const commit = () => {
        root.dataset.theme = resolved;
        root.dataset.themeMode = normalized;
        localStorage.setItem("vibeoraThemeMode", normalized);
        if (themeColorMeta) {
            themeColorMeta.setAttribute("content", resolved === "light" ? "#f3f6f0" : "#090e0b");
        }
        syncThemeUI(normalized);
    };

    const motionFull = root.dataset.motion !== "reduced";
    const canTransition =
        typeof document.startViewTransition === "function" &&
        eventOrigin &&
        motionFull &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (canTransition) {
        const rect = eventOrigin.getBoundingClientRect();
        const x = `${Math.round(rect.left + rect.width / 2)}px`;
        const y = `${Math.round(rect.top + rect.height / 2)}px`;
        root.style.setProperty("--vt-x", x);
        root.style.setProperty("--vt-y", y);
        document.startViewTransition(commit);
    } else {
        commit();
    }

    if (!silent) {
        const label = normalized === "system" ? `Auto (${resolved})` : normalized.charAt(0).toUpperCase() + normalized.slice(1);
        showToast(`Theme: ${label}`);
    }
}

function syncThemeUI(mode) {
    const index = Math.max(0, THEME_MODES.indexOf(mode));
    if (segmentedThumb) {
        segmentedThumb.style.transform = `translateX(${index * 100}%)`;
    }
    themeModeControl.querySelectorAll("button").forEach(btn => {
        const active = btn.dataset.mode === mode;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-checked", String(active));
    });
}

function applyAccent(accent, silent = false) {
    const allowed = ["sage", "gold", "ocean", "rose"];
    const picked = allowed.includes(accent) ? accent : "sage";
    document.documentElement.dataset.accent = picked;
    localStorage.setItem("vibeoraAccent", picked);
    document.querySelectorAll("[data-accent-pick]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.accentPick === picked);
    });
    if (!silent) {
        showToast(`Accent vibe: ${picked.charAt(0).toUpperCase() + picked.slice(1)}`);
    }
}

function applyMotion(motion, silent = false) {
    const mode = motion === "reduced" ? "reduced" : "full";
    document.documentElement.dataset.motion = mode;
    localStorage.setItem("vibeoraMotion", mode);
    if (motionToggle) {
        motionToggle.setAttribute("aria-checked", String(mode === "full"));
    }
    if (!silent) {
        showToast(mode === "full" ? "Full animations enabled" : "Reduced motion enabled");
    }
}

// Initialize Theme Controls
syncThemeUI(getThemeMode());
applyAccent(localStorage.getItem("vibeoraAccent") || "sage", true);
applyMotion(localStorage.getItem("vibeoraMotion") || "full", true);

systemDarkMQ.addEventListener("change", () => {
    if (getThemeMode() === "system") {
        applyTheme("system", null, true);
    }
});

function toggleQuickTheme(triggerEl) {
    const current = document.documentElement.dataset.theme;
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next, triggerEl);
}

document.getElementById("themeQuickToggle").addEventListener("click", e => {
    toggleQuickTheme(e.currentTarget);
});
document.getElementById("mobileThemeToggle").addEventListener("click", e => {
    toggleQuickTheme(e.currentTarget);
});

themeModeControl.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.mode, btn));
});

document.querySelectorAll("[data-accent-pick]").forEach(btn => {
    btn.addEventListener("click", () => applyAccent(btn.dataset.accentPick));
});

motionToggle.addEventListener("click", () => {
    const isFull = document.documentElement.dataset.motion !== "reduced";
    applyMotion(isFull ? "reduced" : "full");
});

function toggleThemePopover(forceState) {
    const open = typeof forceState === "boolean" ? forceState : themePopover.hidden;
    themePopover.hidden = !open;
    themeStudioBtn.setAttribute("aria-expanded", String(open));
}

themeStudioBtn.addEventListener("click", e => {
    e.stopPropagation();
    toggleThemePopover();
});
mobileSettingsBtn.addEventListener("click", e => {
    e.stopPropagation();
    toggleThemePopover();
});
document.getElementById("closeThemePopover").addEventListener("click", () => toggleThemePopover(false));

document.addEventListener("click", e => {
    if (!themePopover.hidden && !themePopover.contains(e.target) && e.target !== themeStudioBtn && e.target !== mobileSettingsBtn) {
        toggleThemePopover(false);
    }
});

// ============================================================
// SCROLL EFFECTS, REVEAL & POINTER SPOTLIGHT
// ============================================================

function updateScrollUI() {
    const scrollY = window.scrollY || 0;
    topbar.classList.toggle("scrolled", scrollY > 18);

    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
    scrollProgress.style.transform = `scaleX(${progress})`;
}
window.addEventListener("scroll", updateScrollUI, { passive: true });
updateScrollUI();

// Scroll-reveal sections
const revealEls = document.querySelectorAll(".reveal-on-scroll");
if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
        entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    revealObserver.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );
    revealEls.forEach(el => revealObserver.observe(el));

    // Active section highlight in sidebar & mobile bottom nav
    const navObserver = new IntersectionObserver(
        entries => {
            const visible = entries
                .filter(entry => entry.isIntersecting)
                .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
            if (!visible) return;
            const id = visible.target.id === "discover" ? "home" : visible.target.id;
            setActiveNav(id);
        },
        { threshold: [0.25, 0.55], rootMargin: "-15% 0px -45% 0px" }
    );
    ["home", "collections", "discover", "favorites", "recentSection"].forEach(id => {
        const node = document.getElementById(id);
        if (node) navObserver.observe(node);
    });
} else {
    revealEls.forEach(el => el.classList.add("is-visible"));
}

function setActiveNav(sectionId) {
    document.querySelectorAll(".nav-link, .mobile-nav-link").forEach(link => {
        const match = link.dataset.section === sectionId;
        link.classList.toggle("active", match);
    });
}

// Pointer-tracking spotlight highlight (fine pointers only)
if (window.matchMedia("(pointer: fine)").matches) {
    document.addEventListener("pointermove", e => {
        const card = e.target.closest(".spotlight-card, .song-card");
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        card.style.setProperty("--my", `${e.clientY - rect.top}px`);
    }, { passive: true });
}

// ============================================================
// YOUTUBE PLAYER & MEDIA SESSION
// ============================================================

function setPlaybackVisualState(playing) {
    isPlaying = playing;
    document.body.classList.toggle("is-playing", playing);
    if ("mediaSession" in navigator) {
        try {
            navigator.mediaSession.playbackState = playing ? "playing" : "paused";
        } catch {}
    }
}

function updateMediaSession(song) {
    if (!("mediaSession" in navigator) || !song) return;
    try {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: song.title,
            artist: song.artist,
            album: "Vibeora",
            artwork: [
                { src: song.thumbnail || FALLBACK_ART, sizes: "512x512", type: "image/jpeg" }
            ]
        });
        navigator.mediaSession.setActionHandler("play", () => playerReady && player?.playVideo());
        navigator.mediaSession.setActionHandler("pause", () => playerReady && player?.pauseVideo());
        navigator.mediaSession.setActionHandler("previoustrack", playPreviousSong);
        navigator.mediaSession.setActionHandler("nexttrack", playNextSong);
    } catch {}
}

window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player("youtubePlayer", {
        width: "100%",
        height: "100%",
        playerVars: {
            autoplay: 1,
            controls: 1,
            rel: 0,
            playsinline: 1
        },
        events: {
            onReady: function () {
                playerReady = true;
                if (pendingVideoId) {
                    player.loadVideoById(pendingVideoId);
                    pendingVideoId = null;
                }
            },
            onStateChange: function (event) {
                if (event.data === YT.PlayerState.PLAYING) {
                    playerStatus.textContent = "Now playing";
                    setPlaybackVisualState(true);
                } else if (event.data === YT.PlayerState.PAUSED) {
                    playerStatus.textContent = "Paused";
                    setPlaybackVisualState(false);
                } else if (event.data === YT.PlayerState.ENDED) {
                    if (isRepeat && currentSong) {
                        player.seekTo(0, true);
                        player.playVideo();
                        return;
                    }
                    playerStatus.textContent = "Playing next song...";
                    playNextSong();
                } else if (event.data === YT.PlayerState.BUFFERING) {
                    playerStatus.textContent = "Buffering...";
                }
            },
            onError: function () {
                setPlaybackVisualState(false);
                playerStatus.textContent = "This video is unavailable. Skipping to next...";
                showToast("Track unavailable on YouTube");
            }
        }
    });
};

// ============================================================
// SEARCH
// ============================================================

searchForm.addEventListener("submit", event => {
    event.preventDefault();
    currentFilter = "";
    updateFilterButtons();
    searchSongs(searchInput.value);
    document.getElementById("discover").scrollIntoView({ behavior: "smooth" });
});

async function searchSongs(query) {
    const clean = (query || "").trim();
    if (!clean) return;

    searchInput.value = clean;
    resultsContainer.innerHTML = Array(4).fill('<div class="skeleton"></div>').join("");

    document.getElementById("sectionTitle").textContent = "Searching...";
    document.getElementById("resultCount").textContent = `Finding "${clean}" for you.`;

    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(clean)}`);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Search failed.");
        }

        songs = Array.isArray(data) ? data : [];
        currentIndex = currentSong ? songs.findIndex(s => s.videoId === currentSong.videoId) : -1;
        applyFilter();
    } catch (error) {
        resultsContainer.innerHTML = `<p class="error-message">${escapeHTML(error.message)}</p>`;
        document.getElementById("sectionTitle").textContent = "Couldn't load music";
        document.getElementById("resultCount").textContent = "Check your connection and try again.";
    }
}

// ============================================================
// LANGUAGE FILTER
// ============================================================

function applyFilter() {
    if (currentFilter === "Telugu") {
        visibleSongs = songs.filter(song =>
            /telugu|tollywood/i.test(song.title + " " + song.artist)
        );
    } else if (currentFilter === "English") {
        visibleSongs = songs.filter(song =>
            !/telugu|tollywood/i.test(song.title + " " + song.artist)
        );
    } else {
        visibleSongs = [...songs];
    }

    document.getElementById("sectionTitle").textContent =
        currentFilter ? `${currentFilter} music` : "Made for your ears";
    document.getElementById("resultCount").textContent =
        `${visibleSongs.length} ${visibleSongs.length === 1 ? "song" : "songs"} found`;

    renderSongs(visibleSongs, resultsContainer);
}

document.querySelectorAll(".filter-chip").forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.language;
        updateFilterButtons();
        applyFilter();
    });
});

function updateFilterButtons() {
    document.querySelectorAll(".filter-chip").forEach(button => {
        const active = button.dataset.language === currentFilter;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
    });
}

// ============================================================
// SONG CARDS
// ============================================================

function renderSongs(songList, container) {
    if (!songList.length) {
        container.innerHTML = `<p class="empty-message">Nothing here yet. Search for some music to get started.</p>`;
        return;
    }

    container.innerHTML = songList.map((song, idx) => {
        const isFav = favorites.some(item => item.videoId === song.videoId);
        const isCurrent = currentSong && currentSong.videoId === song.videoId;
        const safeId = escapeHTML(song.videoId);

        return `
            <article class="song-card ${isCurrent ? "is-current" : ""}" data-card-play="${safeId}" style="--stagger: ${Math.min(idx, 11)}">
                <div class="song-art-wrap">
                    <img
                        class="song-art"
                        src="${escapeHTML(song.thumbnail || FALLBACK_ART)}"
                        alt="${escapeHTML(song.title)}"
                        loading="lazy"
                    >
                    <button
                        type="button"
                        class="favorite-button ${isFav ? "is-favorite" : ""}"
                        data-favorite="${safeId}"
                        aria-label="${isFav ? "Remove from favorites" : "Add to favorites"}"
                    >${isFav ? "♥" : "♡"}</button>

                    ${isCurrent ? `
                        <span class="playing-card-badge">
                            <span class="mini-eq small" aria-hidden="true"><span></span><span></span><span></span></span>
                            Playing
                        </span>
                    ` : ""}

                    <button
                        type="button"
                        class="song-play"
                        data-play="${safeId}"
                        aria-label="Play ${escapeHTML(song.title)}"
                    >
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                    </button>
                </div>

                <div class="song-info">
                    <h3>${escapeHTML(song.title)}</h3>
                    <p>${escapeHTML(song.artist)}</p>
                </div>
            </article>
        `;
    }).join("");
}

function renderUpNext() {
    if (!activeQueue.length) {
        upNextCount.textContent = "Queue empty";
        upNextList.innerHTML = `<p class="empty-message">Play a song to populate your queue.</p>`;
        return;
    }

    upNextCount.textContent = `${activeQueue.length} tracks`;
    upNextList.innerHTML = activeQueue.map((song, idx) => {
        const active = idx === currentIndex;
        return `
            <button type="button" class="up-next-item ${active ? "is-active" : ""}" data-queue-index="${idx}">
                <img src="${escapeHTML(song.thumbnail || FALLBACK_ART)}" alt="" loading="lazy">
                <span class="up-next-item-text">
                    <strong>${escapeHTML(song.title)}</strong>
                    <span>${escapeHTML(song.artist)}</span>
                </span>
            </button>
        `;
    }).join("");
}

// Delegated card & queue clicks
document.addEventListener("click", event => {
    const favoriteButton = event.target.closest("[data-favorite]");
    if (favoriteButton) {
        event.stopPropagation();
        toggleFavorite(favoriteButton.dataset.favorite, favoriteButton);
        return;
    }

    const queueItem = event.target.closest("[data-queue-index]");
    if (queueItem) {
        const idx = Number(queueItem.dataset.queueIndex);
        if (!Number.isNaN(idx) && activeQueue[idx]) {
            currentIndex = idx;
            playSong(activeQueue[currentIndex], true);
        }
        return;
    }

    const playTarget = event.target.closest("[data-play], [data-card-play]");
    if (playTarget) {
        const videoId = playTarget.dataset.play || playTarget.dataset.cardPlay;
        const source = playTarget.closest(".song-grid");
        let queue = visibleSongs;
        if (source === favoriteResults) queue = favorites;
        else if (source === recentResults) queue = history;

        const index = queue.findIndex(song => song.videoId === videoId);
        if (index !== -1) {
            activeQueue = [...queue];
            currentIndex = index;
            playSong(activeQueue[currentIndex], true);
        }
    }
});

// ============================================================
// PLAYBACK
// ============================================================

function openPlayerOverlay() {
    nowPlayingPanel.classList.add("open");
    nowPlayingPanel.setAttribute("aria-hidden", "false");
    document.body.classList.add("overlay-open");
}

function closePlayerOverlay() {
    nowPlayingPanel.classList.remove("open");
    nowPlayingPanel.setAttribute("aria-hidden", "true");
    document.body.classList.remove("overlay-open");
}

function syncCurrentFavoriteButtons() {
    const isFav = currentSong && favorites.some(item => item.videoId === currentSong.videoId);
    [miniFavBtn, overlayFavBtn].forEach(btn => {
        if (!btn) return;
        btn.classList.toggle("is-favorite", Boolean(isFav));
        btn.textContent = isFav ? "♥" : "♡";
    });
}

function playSong(song, openOverlay = false) {
    if (!song) return;
    currentSong = song;

    if (openOverlay) openPlayerOverlay();

    const thumb = song.thumbnail || FALLBACK_ART;
    nowPlayingTitle.textContent = song.title;
    nowPlayingArtist.textContent = song.artist;
    nowPlayingCover.src = thumb;
    playerArt.src = thumb;
    playerTitle.textContent = song.title;
    playerArtist.textContent = song.artist;
    nowPlayingBackground.style.backgroundImage = `url("${thumb}")`;
    playerStatus.textContent = "Loading song...";
    document.getElementById("queueLabel").textContent =
        `Track ${currentIndex + 1} of ${activeQueue.length} in your queue${isShuffle ? " · Shuffle on" : ""}${isRepeat ? " · Repeat on" : ""}.`;

    if (playerReady && player) {
        player.loadVideoById(song.videoId);
    } else {
        pendingVideoId = song.videoId;
        playerStatus.textContent = "Preparing YouTube player...";
    }

    syncCurrentFavoriteButtons();
    updateMediaSession(song);
    saveToHistory(song);
    updateHistory();
    applyFilter();
    updateFavorites();
    renderUpNext();
}

function playNextSong() {
    if (!activeQueue.length) return;
    if (isShuffle && activeQueue.length > 1) {
        let nextIdx = currentIndex;
        while (nextIdx === currentIndex) {
            nextIdx = Math.floor(Math.random() * activeQueue.length);
        }
        currentIndex = nextIdx;
        playSong(activeQueue[currentIndex]);
        return;
    }

    if (currentIndex < activeQueue.length - 1) {
        currentIndex++;
        playSong(activeQueue[currentIndex]);
    } else {
        setPlaybackVisualState(false);
        playerStatus.textContent = "End of queue";
        document.getElementById("queueLabel").textContent =
            "You've reached the end. Search for more songs to keep listening.";
    }
}

function playPreviousSong() {
    if (!activeQueue.length) return;
    if (currentIndex > 0) {
        currentIndex--;
        playSong(activeQueue[currentIndex]);
    } else if (playerReady && player) {
        player.seekTo(0, true);
        player.playVideo();
    }
}

function togglePlayPause() {
    if (!playerReady || !player) {
        if (!currentSong && visibleSongs.length) {
            activeQueue = [...visibleSongs];
            currentIndex = 0;
            playSong(activeQueue[0], false);
        }
        return;
    }
    const state = player.getPlayerState();
    if (state === YT.PlayerState.PLAYING) {
        player.pauseVideo();
    } else {
        player.playVideo();
    }
}

document.getElementById("nextButton").addEventListener("click", playNextSong);
document.getElementById("previousButton").addEventListener("click", playPreviousSong);
document.getElementById("playPauseButton").addEventListener("click", togglePlayPause);
document.getElementById("miniNextBtn").addEventListener("click", playNextSong);
document.getElementById("miniPrevBtn").addEventListener("click", playPreviousSong);
document.getElementById("miniPlayPauseBtn").addEventListener("click", togglePlayPause);

document.getElementById("shuffleButton").addEventListener("click", e => {
    isShuffle = !isShuffle;
    e.currentTarget.classList.toggle("active", isShuffle);
    showToast(isShuffle ? "Shuffle enabled" : "Shuffle off");
});

document.getElementById("repeatButton").addEventListener("click", e => {
    isRepeat = !isRepeat;
    e.currentTarget.classList.toggle("active", isRepeat);
    showToast(isRepeat ? "Repeat one enabled" : "Repeat off");
});

miniFavBtn.addEventListener("click", () => {
    if (currentSong) toggleFavorite(currentSong.videoId, miniFavBtn);
});
overlayFavBtn.addEventListener("click", () => {
    if (currentSong) toggleFavorite(currentSong.videoId, overlayFavBtn);
});

document.getElementById("openPlayer").addEventListener("click", openPlayerOverlay);
document.getElementById("miniOpenTrigger").addEventListener("click", openPlayerOverlay);
document.getElementById("closePlayer").addEventListener("click", closePlayerOverlay);

// ============================================================
// FAVORITES & RECENTLY PLAYED
// ============================================================

function toggleFavorite(videoId, buttonEl) {
    const song =
        songs.find(item => item.videoId === videoId) ||
        history.find(item => item.videoId === videoId) ||
        favorites.find(item => item.videoId === videoId) ||
        (currentSong && currentSong.videoId === videoId ? currentSong : null);

    if (!song) return;

    const exists = favorites.some(item => item.videoId === videoId);
    if (exists) {
        favorites = favorites.filter(item => item.videoId !== videoId);
        showToast("Removed from favorites");
    } else {
        favorites.unshift(song);
        showToast("Saved to favorites ♥");
        if (buttonEl) {
            buttonEl.classList.remove("pop");
            void buttonEl.offsetWidth;
            buttonEl.classList.add("pop");
        }
    }

    localStorage.setItem("vibeoraFavorites", JSON.stringify(favorites));
    updateFavorites();
    applyFilter();
    syncCurrentFavoriteButtons();
}

function updateBadges() {
    const favCount = favorites.length;
    favoriteCountPill.textContent = favCount;
    recentCountPill.textContent = history.length;
    favNavBadge.textContent = favCount;
    favNavBadge.hidden = favCount === 0;
}

function updateFavorites() {
    renderSongs(favorites, favoriteResults);
    updateBadges();
}

function saveToHistory(song) {
    history = history.filter(item => item.videoId !== song.videoId);
    history.unshift(song);
    history = history.slice(0, 12);
    localStorage.setItem("vibeoraHistory", JSON.stringify(history));
}

function updateHistory() {
    renderSongs(history, recentResults);
    updateBadges();
}

document.getElementById("clearHistory").addEventListener("click", () => {
    if (!history.length) return;
    history = [];
    localStorage.removeItem("vibeoraHistory");
    updateHistory();
    showToast("Listening history cleared");
});

// ============================================================
// COLLECTIONS, HERO & NAVIGATION
// ============================================================

document.querySelectorAll("[data-query]").forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = "";
        updateFilterButtons();
        searchSongs(button.dataset.query);
        document.getElementById("discover").scrollIntoView({ behavior: "smooth" });
    });
});

document.getElementById("exploreButton").addEventListener("click", () => {
    document.getElementById("discover").scrollIntoView({ behavior: "smooth" });
});

document.getElementById("surpriseButton").addEventListener("click", () => {
    const pick = SURPRISE_QUERIES[Math.floor(Math.random() * SURPRISE_QUERIES.length)];
    currentFilter = "";
    updateFilterButtons();
    showToast(`Spinning: ${pick}`);
    searchSongs(pick);
    document.getElementById("discover").scrollIntoView({ behavior: "smooth" });
});

document.querySelectorAll(".nav-link, .mobile-nav-link").forEach(link => {
    link.addEventListener("click", () => {
        setActiveNav(link.dataset.section);
    });
});

// ============================================================
// KEYBOARD SHORTCUTS (Laptop / Desktop)
// ============================================================

document.addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || e.target.isContentEditable;

    if (e.key === "Escape") {
        if (!iosInstallModal.hidden) { iosInstallModal.hidden = true; return; }
        if (!themePopover.hidden) { toggleThemePopover(false); return; }
        if (nowPlayingPanel.classList.contains("open")) { closePlayerOverlay(); return; }
    }

    if (typing) return;

    if (e.key === "/") {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
    } else if (e.code === "Space" && currentSong) {
        e.preventDefault();
        togglePlayPause();
    } else if (e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        toggleQuickTheme(themeStudioBtn);
    } else if (e.shiftKey && e.key === "ArrowRight") {
        playNextSong();
    } else if (e.shiftKey && e.key === "ArrowLeft") {
        playPreviousSong();
    }
});

// ============================================================
// ONLINE / OFFLINE STATUS
// ============================================================

const networkStatus = document.getElementById("networkStatus");
const networkLabel = document.getElementById("networkLabel");

function updateNetworkUI(notify = false) {
    const online = navigator.onLine;
    networkStatus.classList.toggle("offline", !online);
    networkLabel.textContent = online ? "Online" : "Offline";
    if (notify) {
        showToast(online ? "Back online" : "You're offline — cached shell active");
    }
}
window.addEventListener("online", () => updateNetworkUI(true));
window.addEventListener("offline", () => updateNetworkUI(true));
updateNetworkUI(false);

// ============================================================
// PWA INSTALLABILITY & SERVICE WORKER
// ============================================================

let deferredInstallPrompt = null;
const sidebarInstallBtn = document.getElementById("sidebarInstallBtn");
const desktopInstallBtn = document.getElementById("desktopInstallBtn");
const mobileInstallBtn = document.getElementById("mobileInstallBtn");
const pwaBanner = document.getElementById("pwaBanner");
const bannerInstallBtn = document.getElementById("bannerInstallBtn");
const dismissPwaBanner = document.getElementById("dismissPwaBanner");
const iosInstallModal = document.getElementById("iosInstallModal");

const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

const isIosSafari = () => {
    const ua = window.navigator.userAgent;
    return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
};

function setInstallButtonsVisible(show) {
    [sidebarInstallBtn, desktopInstallBtn, mobileInstallBtn].forEach(btn => {
        if (btn) btn.hidden = !show;
    });
}

if (!isStandalone() && isIosSafari()) {
    setInstallButtonsVisible(true);
}

window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (!isStandalone()) {
        setInstallButtonsVisible(true);
        const dismissed = sessionStorage.getItem("vibeoraPwaDismissed") === "1";
        if (!dismissed) pwaBanner.hidden = false;
    }
});

async function triggerInstall() {
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === "accepted") {
            showToast("Installing Vibeora...");
            pwaBanner.hidden = true;
            setInstallButtonsVisible(false);
        }
        deferredInstallPrompt = null;
    } else if (isIosSafari()) {
        iosInstallModal.hidden = false;
    } else {
        showToast("Use your browser menu → Install App");
    }
}

[sidebarInstallBtn, desktopInstallBtn, mobileInstallBtn, bannerInstallBtn].forEach(btn => {
    btn?.addEventListener("click", triggerInstall);
});

dismissPwaBanner.addEventListener("click", () => {
    pwaBanner.hidden = true;
    sessionStorage.setItem("vibeoraPwaDismissed", "1");
});

document.getElementById("closeIosModal").addEventListener("click", () => {
    iosInstallModal.hidden = true;
});
document.getElementById("gotItIosBtn").addEventListener("click", () => {
    iosInstallModal.hidden = true;
});
iosInstallModal.addEventListener("click", e => {
    if (e.target === iosInstallModal) iosInstallModal.hidden = true;
});

window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    pwaBanner.hidden = true;
    setInstallButtonsVisible(false);
    showToast("Vibeora installed! Launch from your home screen");
});

// Register Service Worker
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js").then(reg => {
            reg.addEventListener("updatefound", () => {
                const newWorker = reg.installing;
                if (!newWorker) return;
                newWorker.addEventListener("statechange", () => {
                    if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                        showToast("New update ready", "Reload", () => {
                            newWorker.postMessage({ type: "SKIP_WAITING" });
                        });
                    }
                });
            });
        }).catch(() => {});

        let refreshing = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (refreshing) return;
            refreshing = true;
            window.location.reload();
        });
    });
}

// ============================================================
// SAFE HTML ESCAPING
// ============================================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[ch]));
}

// ============================================================
// INITIAL BOOT
// ============================================================

updateFavorites();
updateHistory();
renderUpNext();

const params = new URLSearchParams(window.location.search);
const initialQuery = params.get("q") || "popular Telugu and English songs";
searchSongs(initialQuery);
